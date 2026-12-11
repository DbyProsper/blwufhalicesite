'use client';

// The admin screens. Each one edits part of the draft through `update`; AdminApp saves and previews it.

import { Fragment, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Block, BlockType, Cell, EventItem, Gathering, Message, Ministry, Page, SiteContent, Submission, VersionMeta } from '@/lib/types';
import {
  BLOCKS,
  blockFields,
  blockSummary,
  cellFields,
  eventFields,
  gatheringFields,
  messageFields,
  ministryFields,
  newCell,
  newEvent,
  newGathering,
  newMessage,
  newMinistry,
  newPage,
  pageFields,
  settingsGroups,
} from '@/lib/schemas';
import { DAYS, formatTime } from '@/lib/schedule';
import { cx, findPlaceholders, formatDate, lastSunday, latestMessage, normalizeContent, slugify, todayIn, uid, whatsappLink } from '@/lib/util';
import { Btn, CollectionEditor, FieldsEditor, move } from './fields';
import { MediaLibrary } from './MediaLibrary';

export type ViewId =
  | 'home'
  | 'message'
  | 'gatherings'
  | 'events'
  | 'pages'
  | 'people'
  | 'photos'
  | 'inbox'
  | 'settings'
  | 'history'
  | 'team'
  | 'leaders'
  | 'library'
  | 'responses'
  | 'members'
  | 'attendance'
  | 'followup'
  | 'analytics'
  | 'departments';

export type Focus = { pageId?: string; blockId?: string; itemId?: string; group?: string; tab?: string };

export type ViewProps = {
  content: SiteContent;
  update: (fn: (c: SiteContent) => SiteContent) => void;
  go: (view: ViewId, focus?: Focus) => void;
  focus: Focus;
  showInPreview: (path: string, blockId?: string) => void;
};

type Obj = Record<string, unknown>;

export function ViewHead({ title, intro, children }: { title: string; intro?: ReactNode; children?: ReactNode }) {
  return (
    <header className="a-view-head">
      <div>
        <h1 className="a-h1">{title}</h1>
        {intro && <p className="a-intro">{intro}</p>}
      </div>
      {children && <div className="a-view-actions">{children}</div>}
    </header>
  );
}

/* ---------- where things live (for the checklist and photo usage) ---------- */

const COLLECTIONS: Record<string, { view: ViewId; label: string; name: (x: Obj) => string; tab?: string }> = {
  gatherings: { view: 'gatherings', label: 'Gatherings', name: (x) => String(x.name || '') },
  messages: { view: 'message', label: 'Sunday messages', name: (x) => String(x.title || formatDate(String(x.date || '')) || '') },
  events: { view: 'events', label: 'Events', name: (x) => String(x.title || '') },
  ministries: { view: 'people', label: 'Ministry teams', name: (x) => String(x.name || ''), tab: 'ministries' },
  cells: { view: 'people', label: 'Cells', name: (x) => String(x.name || ''), tab: 'cells' },
};

export function describePath(content: SiteContent, path: (string | number)[]): { label: string; view: ViewId; focus: Focus } {
  const [root, a, b, c] = path;
  if (root === 'settings') {
    const g = settingsGroups.find((grp) => grp.fields.some((f) => f.k === a));
    return { label: `Site settings › ${g?.title ?? String(a)}`, view: 'settings', focus: { group: g?.id } };
  }
  if (root === 'pages' && typeof a === 'number') {
    const page = content.pages[a];
    if (b === 'blocks' && typeof c === 'number') {
      const block = page?.blocks[c];
      const label = block ? BLOCKS[block.type]?.label ?? block.type : 'section';
      return { label: `Page “${page?.title ?? ''}” › ${label}`, view: 'pages', focus: { pageId: page?.id, blockId: block?.id } };
    }
    return { label: `Page “${page?.title ?? ''}” › page settings`, view: 'pages', focus: { pageId: page?.id } };
  }
  const coll = COLLECTIONS[String(root)];
  if (coll && typeof a === 'number') {
    const item = (content[root as keyof SiteContent] as unknown as Obj[])[a] || {};
    return { label: `${coll.label} › ${coll.name(item) || 'untitled'}`, view: coll.view, focus: { itemId: String(item.id || ''), tab: coll.tab } };
  }
  return { label: String(root), view: 'home', focus: {} };
}

function walkStrings(v: unknown, path: (string | number)[], hit: (s: string, path: (string | number)[]) => void) {
  if (typeof v === 'string') hit(v, path);
  else if (Array.isArray(v)) v.forEach((x, i) => walkStrings(x, [...path, i], hit));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walkStrings(x, [...path, k], hit);
}

export function findUses(content: SiteContent, src: string) {
  const out = new Set<string>();
  walkStrings(content, [], (s, p) => {
    if (s === src) out.add(describePath(content, p).label);
  });
  return [...out];
}

const fmtStamp = (iso: string | null | undefined, timeZone = 'Africa/Johannesburg') =>
  iso ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone }).format(new Date(iso)) : '';

/* ---------- Home ---------- */

export function HomeView({
  content,
  go,
  dirty,
  changes,
  publishedAt,
  onPublish,
  onPreview,
  inboxNew,
}: ViewProps & {
  dirty: boolean;
  changes: string[];
  publishedAt: string | null;
  onPublish: () => void;
  onPreview: () => void;
  inboxNew: number | null;
}) {
  const tz = content.settings.timeZone;
  const groups = useMemo(() => {
    const map = new Map<string, { label: string; view: ViewId; focus: Focus; bits: string[] }>();
    for (const ph of findPlaceholders(content)) {
      const where = describePath(content, ph.path);
      const entry = map.get(where.label) ?? { ...where, bits: [] };
      entry.bits.push(...(ph.text.match(/\[[^\]\n]+\](?!\()/g) ?? []));
      map.set(where.label, entry);
    }
    return [...map.values()];
  }, [content]);
  const total = groups.reduce((n, g) => n + g.bits.length, 0);
  const sunday = lastSunday(tz);
  const latest = latestMessage(content);
  const today = todayIn(tz);
  const upcoming = content.events.filter((e) => !e.hidden && e.date && (e.endDate || e.date) >= today).length;

  return (
    <>
      <ViewHead
        title="Welcome back"
        intro="Change anything on the website from here. Your changes save automatically as a draft. Visitors only see them after you press Publish."
      />

      <section className={cx('a-card a-status', dirty ? 'is-dirty' : 'is-clean')}>
        <div>
          <strong>{dirty ? 'You have changes that are not live yet.' : 'The live site is up to date.'}</strong>
          <p className="a-muted">
            {dirty
              ? changes.slice(0, 6).join(' · ') + (changes.length > 6 ? ` · +${changes.length - 6} more` : '')
              : publishedAt
                ? `Last published ${fmtStamp(publishedAt, tz)}.`
                : 'Nothing has been published yet. The live site is showing the starter content.'}
          </p>
        </div>
        <div className="a-row">
          <Btn onClick={onPreview}>Preview</Btn>
          <Btn kind="primary" onClick={onPublish} disabled={!dirty}>
            Publish
          </Btn>
        </div>
      </section>

      <h2 className="a-h2">Quick jobs</h2>
      <div className="a-quick">
        <QuickCard
          title="Post Sunday’s message"
          text={latest?.date === sunday ? `Done for ${formatDate(sunday, { day: 'numeric', month: 'long' })}` : `Nothing for ${formatDate(sunday, { day: 'numeric', month: 'long' })} yet`}
          warn={latest?.date !== sunday}
          onClick={() => go('message')}
        />
        <QuickCard title="Add an event" text={`${upcoming} upcoming`} onClick={() => go('events')} />
        <QuickCard title="Gathering times & venues" text={`${content.gatherings.filter((g) => !g.hidden).length} each week`} onClick={() => go('gatherings')} />
        <QuickCard title="Upload or replace photos" text="Photo library" onClick={() => go('photos')} />
        <QuickCard
          title="Announcement bar"
          text={content.settings.announcement.show ? 'Showing on every page' : 'Turned off'}
          onClick={() => go('settings', { group: 'announcement' })}
        />
        <QuickCard title="Inbox" text={inboxNew === null ? 'Loading…' : `${inboxNew} new`} warn={!!inboxNew} onClick={() => go('inbox')} />
      </div>

      <h2 className="a-h2">
        Still to fill in <span className="a-count">{total}</span>
      </h2>
      <p className="a-help">
        Text in [square brackets] is a placeholder. It shows in the preview so you can find it, but it is hidden on the live site until you replace it.
      </p>
      {groups.length === 0 ? (
        <p className="a-empty">Nothing left to fill in.</p>
      ) : (
        <ul className="a-checklist">
          {groups.map((g) => (
            <li key={g.label}>
              <div>
                <strong>{g.label}</strong>
                <span className="a-muted">
                  {g.bits.slice(0, 3).join(' ')}
                  {g.bits.length > 3 ? ` +${g.bits.length - 3} more` : ''}
                </span>
              </div>
              <Btn small onClick={() => go(g.view, g.focus)}>
                Fill in
              </Btn>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function QuickCard({ title, text, onClick, warn }: { title: string; text: string; onClick: () => void; warn?: boolean }) {
  return (
    <button type="button" className={cx('a-card a-quick-card', warn && 'is-warn')} onClick={onClick}>
      <strong>{title}</strong>
      <span>{text}</span>
    </button>
  );
}

/* ---------- Sunday message ---------- */

export function MessagesView({ content, update, focus, showInPreview }: ViewProps) {
  const sunday = lastSunday(content.settings.timeZone);
  const [openId, setOpenId] = useState<string | null>(focus.itemId ?? null);
  const sorted = useMemo(() => [...content.messages].sort((a, b) => (b.date || '').localeCompare(a.date || '')), [content.messages]);
  const latest = sorted[0];
  const hasThisSunday = content.messages.some((m) => m.date === sunday);

  useEffect(() => showInPreview('/'), [showInPreview]);

  const add = () => {
    const m = newMessage(sunday);
    update((c) => ({ ...c, messages: [m, ...c.messages] }));
    setOpenId(m.id);
  };

  return (
    <>
      <ViewHead
        title="Sunday message"
        intro="Every Sunday: add the new message, fill it in and press Publish. The newest date shows on the home page; older ones move to the Messages page."
      />
      {!hasThisSunday && (
        <div className="a-callout">
          <span>
            No message for Sunday <b>{formatDate(sunday)}</b> yet.
          </span>
          <Btn kind="primary" onClick={add}>
            Add this Sunday’s message
          </Btn>
        </div>
      )}
      <CollectionEditor<Message>
        items={sorted}
        onChange={(items) => update((c) => ({ ...c, messages: items }))}
        fields={messageFields}
        make={() => newMessage(hasThisSunday ? '' : sunday)}
        title={(m) => m.title || 'Untitled message'}
        subtitle={(m) => [formatDate(m.date) || 'No date', m.minister].filter(Boolean).join(' · ')}
        badge={(m) => (m.id === latest?.id ? <span className="a-pill a-pill-live">On the home page</span> : null)}
        addLabel="New Sunday message"
        empty="No messages yet."
        openId={openId}
        setOpenId={setOpenId}
        addAtTop
        noReorder
      />
    </>
  );
}

/* ---------- Gatherings ---------- */

export function GatheringsView({ content, update, focus, showInPreview }: ViewProps) {
  const [openId, setOpenId] = useState<string | null>(focus.itemId ?? null);
  useEffect(() => showInPreview('/'), [showInPreview]);
  return (
    <>
      <ViewHead
        title="Gatherings"
        intro="Your weekly services. They power the cards on the home page, the countdown, the footer and the “Add to calendar” invites. Hide one during exams or holidays."
      />
      <CollectionEditor<Gathering>
        items={content.gatherings}
        onChange={(items) => update((c) => ({ ...c, gatherings: items }))}
        fields={gatheringFields}
        make={newGathering}
        title={(g) => g.name}
        subtitle={(g) => `${DAYS[g.day] ?? ''} · ${formatTime(g.time)} · ${g.venue || 'venue not set'}`}
        badge={(g) => (g.hidden ? <span className="a-pill">Hidden</span> : null)}
        addLabel="Add a gathering"
        empty="No gatherings yet."
        openId={openId}
        setOpenId={setOpenId}
      />
    </>
  );
}

/* ---------- Events ---------- */

export function EventsView({ content, update, focus, showInPreview }: ViewProps) {
  const [openId, setOpenId] = useState<string | null>(focus.itemId ?? null);
  const today = todayIn(content.settings.timeZone);
  const sorted = useMemo(
    () =>
      [...content.events].sort((a, b) => {
        if (!a.date !== !b.date) return a.date ? 1 : -1; // "Date TBA" first
        return (b.date || '').localeCompare(a.date || '');
      }),
    [content.events],
  );
  const eventsSlug = content.pages.find((p) => p.slug && p.blocks.some((b) => b.type === 'events'))?.slug;
  useEffect(() => showInPreview(eventsSlug ? `/${eventsSlug}` : '/'), [showInPreview, eventsSlug]);

  return (
    <>
      <ViewHead title="Events" intro="Camps, conferences, outreaches and special services. Past events drop off the “Coming up” lists by themselves." />
      <CollectionEditor<EventItem>
        items={sorted}
        onChange={(items) => update((c) => ({ ...c, events: items }))}
        fields={eventFields}
        make={newEvent}
        title={(e) => e.title}
        subtitle={(e) => [e.date ? formatDate(e.date) : 'Date TBA', e.venue].filter(Boolean).join(' · ')}
        badge={(e) => (
          <>
            {e.featured && <span className="a-pill a-pill-live">Featured</span>}
            {e.hidden && <span className="a-pill">Hidden</span>}
            {e.date && (e.endDate || e.date) < today && <span className="a-pill">Past</span>}
          </>
        )}
        addLabel="Add an event"
        empty="No events yet."
        openId={openId}
        setOpenId={setOpenId}
        addAtTop
        noReorder
      />
    </>
  );
}

/* ---------- Ministries & cells ---------- */

export function PeopleView({ content, update, focus, showInPreview }: ViewProps) {
  const [tab, setTab] = useState(focus.tab === 'cells' ? 'cells' : 'ministries');
  const [openId, setOpenId] = useState<string | null>(focus.itemId ?? null);
  const slug = content.pages.find((p) => p.slug && p.blocks.some((b) => b.type === (tab === 'cells' ? 'cells' : 'ministries')))?.slug;
  useEffect(() => showInPreview(slug ? `/${slug}` : '/'), [showInPreview, slug]);

  return (
    <>
      <ViewHead title="Ministries & cells" intro="Teams students can join, and the cell groups that meet in residences." />
      <div className="a-tabs" role="tablist">
        {[
          ['ministries', `Ministry teams (${content.ministries.length})`],
          ['cells', `Cells (${content.cells.length})`],
        ].map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={cx('a-tab', tab === id && 'is-active')} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'ministries' ? (
        <CollectionEditor<Ministry>
          items={content.ministries}
          onChange={(items) => update((c) => ({ ...c, ministries: items }))}
          fields={ministryFields}
          make={newMinistry}
          title={(m) => m.name}
          subtitle={(m) => m.leader}
          addLabel="Add a team"
          empty="No teams yet."
          openId={openId}
          setOpenId={setOpenId}
        />
      ) : (
        <CollectionEditor<Cell>
          items={content.cells}
          onChange={(items) => update((c) => ({ ...c, cells: items }))}
          fields={cellFields}
          make={newCell}
          title={(c) => c.name}
          subtitle={(c) => [c.area, c.meets].filter(Boolean).join(' · ')}
          addLabel="Add a cell"
          empty="No cells yet."
          openId={openId}
          setOpenId={setOpenId}
        />
      )}
    </>
  );
}

/* ---------- Site settings ---------- */

export function SettingsView({ content, update, focus, showInPreview }: ViewProps) {
  const [open, setOpen] = useState<string | null>(focus.group ?? settingsGroups[0].id);
  useEffect(() => showInPreview('/'), [showInPreview]);
  return (
    <>
      <ViewHead title="Site settings" intro="Name, logo, contact details, social handles, menu, colours and more. These show on every page." />
      <div className="a-accordion">
        {settingsGroups.map((g) => {
          const isOpen = open === g.id;
          const hasPh = g.fields.some((f) => findPlaceholders((content.settings as unknown as Obj)[f.k]).length > 0);
          return (
            <section key={g.id} className={cx('a-card a-acc', isOpen && 'is-open')}>
              <button type="button" className="a-acc-head" onClick={() => setOpen(isOpen ? null : g.id)} aria-expanded={isOpen}>
                <strong>{g.title}</strong>
                {hasPh && <span className="a-pill a-pill-ph">to fill in</span>}
                <span className="a-chev" aria-hidden="true">
                  ▾
                </span>
              </button>
              {isOpen && (
                <div className="a-acc-body">
                  {g.help && <p className="a-help">{g.help}</p>}
                  <FieldsEditor
                    fields={g.fields}
                    value={content.settings as unknown as Obj}
                    onChange={(v) => update((c) => ({ ...c, settings: v as unknown as SiteContent['settings'] }))}
                  />
                </div>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}

/* ---------- Pages & sections ---------- */

const RESERVED = new Set(['admin', 'preview', 'api', 'media', 'images', '_next', 'sitemap.xml', 'robots.txt', 'manifest.webmanifest']);
const cleanSlug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+/, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 60);

const pagePath = (p: Page) => (p.slug ? `/${p.slug}` : '/');

function cloneBlock(b: Block): Block {
  const copy = JSON.parse(JSON.stringify(b)) as Block;
  return { ...copy, id: uid('b') };
}

export function PagesView({ content, update, focus, showInPreview }: ViewProps) {
  const [pageId, setPageId] = useState<string>(focus.pageId ?? content.pages[0]?.id ?? '');
  const [openBlock, setOpenBlock] = useState<string | null>(focus.blockId ?? null);
  const [showSettings, setShowSettings] = useState(false);
  const [picking, setPicking] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const page = content.pages.find((p) => p.id === pageId) ?? content.pages[0];
  const isHome = page?.slug === '';
  const path = page ? pagePath(page) : '/';

  useEffect(() => {
    showInPreview(path, focus.blockId);
    // Only when the page changes; opening sections scrolls separately.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, showInPreview]);

  const setPage = useCallback(
    (fn: (p: Page) => Page) => update((c) => ({ ...c, pages: c.pages.map((p) => (p.id === pageId ? fn(p) : p)) })),
    [update, pageId],
  );
  const setBlocks = (fn: (b: Block[]) => Block[]) => setPage((p) => ({ ...p, blocks: fn(p.blocks) }));

  if (!page) return <p className="a-empty">No pages.</p>;

  const slugTaken = !!page.slug && content.pages.some((p) => p.id !== page.id && p.slug === page.slug);
  const slugReserved = RESERVED.has(page.slug);
  const inMenu = content.settings.nav.some((l) => l.href === path);

  const addPage = () => {
    const title = newTitle.trim();
    if (!title) return;
    let slug = slugify(title) || 'page';
    while (RESERVED.has(slug) || content.pages.some((p) => p.slug === slug)) slug = `${slug}-2`;
    const p = newPage(title, slug);
    update((c) => ({ ...c, pages: [...c.pages, p] }));
    setPageId(p.id);
    setNewTitle('');
    setShowSettings(true);
  };

  const duplicatePage = () => {
    let slug = `${page.slug || 'home'}-copy`;
    while (content.pages.some((p) => p.slug === slug)) slug = `${slug}-2`;
    const copy: Page = { ...JSON.parse(JSON.stringify(page)), id: uid('page'), slug, title: `${page.title} (copy)`, hidden: true };
    copy.blocks = copy.blocks.map((b) => ({ ...b, id: uid('b') }));
    update((c) => ({ ...c, pages: [...c.pages, copy] }));
    setPageId(copy.id);
  };

  const deletePage = () => {
    if (isHome) return;
    if (!window.confirm(`Delete the page “${page.title}”? Menu links to it are removed too. You can undo this until you publish.`)) return;
    update((c) => ({
      ...c,
      pages: c.pages.filter((p) => p.id !== page.id),
      settings: { ...c.settings, nav: c.settings.nav.filter((l) => l.href !== path) },
    }));
    setPageId(content.pages[0].id);
  };

  const addToMenu = () =>
    update((c) => ({ ...c, settings: { ...c.settings, nav: [...c.settings.nav, { label: page.navLabel || page.title, href: path }] } }));

  const insertBlock = (type: BlockType) => {
    const block = BLOCKS[type].make();
    setBlocks((bs) => {
      const at = openBlock ? bs.findIndex((b) => b.id === openBlock) + 1 : bs.length;
      const next = [...bs];
      next.splice(at > 0 ? at : bs.length, 0, block);
      return next;
    });
    setPicking(false);
    setOpenBlock(block.id);
    window.setTimeout(() => showInPreview(path, block.id), 1800);
  };

  const fields = isHome ? pageFields.filter((f) => f.k !== 'slug' && f.k !== 'hidden') : pageFields;

  return (
    <>
      <ViewHead title="Pages & sections" intro="Every page is a stack of sections. Open a section to edit it, use the arrows to reorder, or add new sections and pages." />

      <div className="a-pages">
        <nav className="a-page-list" aria-label="Pages">
          {content.pages.map((p) => (
            <button
              key={p.id}
              type="button"
              className={cx('a-page-item', p.id === page.id && 'is-active')}
              onClick={() => {
                setPageId(p.id);
                setOpenBlock(null);
                setShowSettings(false);
              }}
            >
              <strong>{p.title || 'Untitled'}</strong>
              <span className="a-muted">{pagePath(p)}</span>
              {p.hidden && <span className="a-pill">Hidden</span>}
            </button>
          ))}
          <div className="a-new-page">
            <input
              className="a-input"
              placeholder="New page title"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') addPage();
              }}
            />
            <Btn small onClick={addPage} disabled={!newTitle.trim()}>
              + Add page
            </Btn>
          </div>
        </nav>

        <div className="a-page-main">
          <div className="a-card a-page-bar">
            <div>
              <strong className="a-page-title">{page.title}</strong>
              <span className="a-muted"> {path}</span>
              {page.hidden && <span className="a-pill">Hidden from visitors</span>}
            </div>
            <div className="a-row a-row-wrap">
              <Btn small kind="ghost" onClick={() => setShowSettings((s) => !s)}>
                {showSettings ? 'Close page settings' : 'Page settings'}
              </Btn>
              {!inMenu && !page.hidden && (
                <Btn small kind="ghost" onClick={addToMenu}>
                  Add to menu
                </Btn>
              )}
              <Btn small kind="ghost" onClick={duplicatePage}>
                Duplicate
              </Btn>
              {!isHome && (
                <Btn small kind="danger" onClick={deletePage}>
                  Delete page
                </Btn>
              )}
            </div>
          </div>

          {showSettings && (
            <div className="a-card a-coll-body">
              <FieldsEditor
                fields={fields}
                value={page as unknown as Obj}
                onChange={(v) => {
                  const next = v as unknown as Page;
                  const oldPath = path;
                  const slug = isHome ? '' : cleanSlug(next.slug);
                  const newPath = slug ? `/${slug}` : '/';
                  update((c) => ({
                    ...c,
                    pages: c.pages.map((p) => (p.id === page.id ? { ...next, slug } : p)),
                    // Keep menu links pointing at the page when its address changes.
                    settings:
                      oldPath !== newPath && slug
                        ? { ...c.settings, nav: c.settings.nav.map((l) => (l.href === oldPath ? { ...l, href: newPath } : l)) }
                        : c.settings,
                  }));
                }}
              />
              {!isHome && !page.slug && <p className="a-error">Give this page an address.</p>}
              {slugTaken && <p className="a-error">Another page already uses /{page.slug}. Pick a different address.</p>}
              {slugReserved && <p className="a-error">/{page.slug} is reserved. Pick a different address.</p>}
            </div>
          )}

          <div className="a-blocks">
            {page.blocks.map((b, i) => {
              const info = BLOCKS[b.type];
              const open = openBlock === b.id;
              const hasPh = findPlaceholders(b).length > 0;
              return (
                <Fragment key={b.id}>
                  <div className={cx('a-card a-coll-item a-block', open && 'is-open', b.hidden && 'is-hidden')}>
                    <div className="a-coll-head">
                      <button
                        type="button"
                        className="a-coll-title"
                        aria-expanded={open}
                        onClick={() => {
                          setOpenBlock(open ? null : b.id);
                          if (!open && !b.hidden) showInPreview(path, b.id);
                        }}
                      >
                        <span className="a-block-type">{info?.label ?? b.type}</span>
                        <strong>{blockSummary(b) || info?.description}</strong>
                      </button>
                      <div className="a-coll-badges">
                        {b.hidden && <span className="a-pill">Hidden</span>}
                        {hasPh && <span className="a-pill a-pill-ph">to fill in</span>}
                      </div>
                      <div className="a-list-actions">
                        <button type="button" className="a-icon" title="Move up" disabled={i === 0} onClick={() => setBlocks((bs) => move(bs, i, i - 1))}>
                          ↑
                        </button>
                        <button
                          type="button"
                          className="a-icon"
                          title="Move down"
                          disabled={i === page.blocks.length - 1}
                          onClick={() => setBlocks((bs) => move(bs, i, i + 1))}
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          className="a-icon"
                          title={b.hidden ? 'Show this section' : 'Hide this section'}
                          onClick={() => setBlocks((bs) => bs.map((x) => (x.id === b.id ? { ...x, hidden: !x.hidden } : x)))}
                        >
                          {b.hidden ? '◌' : '●'}
                        </button>
                        <button
                          type="button"
                          className="a-icon"
                          title="Duplicate"
                          onClick={() =>
                            setBlocks((bs) => {
                              const next = [...bs];
                              next.splice(i + 1, 0, cloneBlock(b));
                              return next;
                            })
                          }
                        >
                          ⧉
                        </button>
                        <button
                          type="button"
                          className="a-icon a-icon-danger"
                          title="Delete section"
                          onClick={() => {
                            if (window.confirm(`Delete the “${info?.label ?? b.type}” section? You can undo this until you publish.`)) {
                              setBlocks((bs) => bs.filter((x) => x.id !== b.id));
                            }
                          }}
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                    {open && (
                      <div className="a-coll-body">
                        {info?.description && <p className="a-help">{info.description}</p>}
                        <FieldsEditor
                          fields={blockFields(b.type)}
                          value={b as unknown as Obj}
                          onChange={(v) => setBlocks((bs) => bs.map((x) => (x.id === b.id ? (v as unknown as Block) : x)))}
                        />
                      </div>
                    )}
                  </div>
                </Fragment>
              );
            })}
            <Btn kind="primary" onClick={() => setPicking(true)}>
              + Add a section{openBlock ? ' below the open one' : ''}
            </Btn>
          </div>
        </div>
      </div>

      {picking && (
        <Modal title="Add a section" onClose={() => setPicking(false)} wide>
          <div className="a-block-picker">
            {(Object.keys(BLOCKS) as BlockType[]).map((type) => (
              <button key={type} type="button" className="a-card a-pick" onClick={() => insertBlock(type)}>
                <strong>{BLOCKS[type].label}</strong>
                <span>{BLOCKS[type].description}</span>
              </button>
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}

/* ---------- Photos ---------- */

export function PhotosView({ content }: ViewProps) {
  return (
    <>
      <ViewHead
        title="Photos"
        intro="Upload photos here, then choose them anywhere you see “Choose photo”. To replace a photo on the site, open that section and pick a new one."
      />
      <MediaLibrary usedIn={(src) => findUses(content, src)} />
    </>
  );
}

/* ---------- Inbox ---------- */

const KIND_LABEL: Record<Submission['kind'], string> = { visit: 'Planning a visit', prayer: 'Prayer request', contact: 'Message' };
const FIELD_LABEL: Record<string, string> = {
  name: 'Name',
  phone: 'Phone',
  gathering: 'Coming to',
  residence: 'Residence',
  course: 'Course',
  email: 'Email',
  message: 'Message',
  request: 'Request',
  contact: 'Contact',
};

export function InboxView({ content, onCount }: ViewProps & { onCount: (n: number) => void }) {
  const [items, setItems] = useState<Submission[] | null>(null);
  const [filter, setFilter] = useState<'new' | 'all' | Submission['kind']>('new');
  const [error, setError] = useState('');
  const tz = content.settings.timeZone;

  const load = useCallback(async () => {
    setError('');
    try {
      const res = await fetch('/api/admin/submissions', { cache: 'no-store' });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error);
      setItems(out.submissions);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the inbox.');
      setItems([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (items) onCount(items.filter((s) => !s.handled).length);
  }, [items, onCount]);

  const setHandled = async (s: Submission, handled: boolean) => {
    setItems((cur) => cur?.map((x) => (x.id === s.id ? { ...x, handled } : x)) ?? null);
    const res = await fetch('/api/admin/submissions', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: s.id, handled }),
    });
    if (!res.ok) {
      setError('Could not update that one. Try again.');
      load();
    }
  };

  const remove = async (s: Submission) => {
    if (!window.confirm('Delete this permanently? This cannot be undone.')) return;
    const res = await fetch(`/api/admin/submissions?id=${encodeURIComponent(s.id)}`, { method: 'DELETE' });
    if (res.ok) setItems((cur) => cur?.filter((x) => x.id !== s.id) ?? null);
    else setError('Could not delete that one.');
  };

  const shown = (items ?? []).filter((s) => (filter === 'new' ? !s.handled : filter === 'all' ? true : s.kind === filter));
  const count = (f: typeof filter) => (items ?? []).filter((s) => (f === 'new' ? !s.handled : f === 'all' ? true : s.kind === f)).length;

  return (
    <>
      <ViewHead
        title="Inbox"
        intro="Visit sign-ups, prayer requests and messages from the website. Treat them as private: only admins can see them."
      >
        <a className="a-btn a-btn-default" href="/api/admin/submissions?format=csv" download>
          Download spreadsheet (CSV)
        </a>
      </ViewHead>
      <div className="a-tabs" role="tablist">
        {(['new', 'all', 'visit', 'prayer', 'contact'] as const).map((f) => (
          <button key={f} type="button" role="tab" aria-selected={filter === f} className={cx('a-tab', filter === f && 'is-active')} onClick={() => setFilter(f)}>
            {f === 'new' ? 'New' : f === 'all' ? 'All' : KIND_LABEL[f]} ({count(f)})
          </button>
        ))}
      </div>
      {error && <p className="a-error">{error}</p>}
      {items === null ? (
        <p className="a-muted">Loading…</p>
      ) : shown.length === 0 ? (
        <p className="a-empty">{filter === 'new' ? 'You are all caught up.' : 'Nothing here yet.'}</p>
      ) : (
        <div className="a-inbox">
          {shown.map((s) => {
            const d = s.data as Record<string, string | boolean>;
            const phone = String(d.phone || (typeof d.contact === 'string' && /^[+\d\s()-]{7,}$/.test(d.contact) ? d.contact : '') || '');
            const email = String(d.email || (typeof d.contact === 'string' && d.contact.includes('@') ? d.contact : '') || '');
            const first = String(d.name || '').split(' ')[0];
            const wa = phone ? whatsappLink(phone, `Hi${first ? ` ${first}` : ''}, this is ${content.settings.shortName || content.settings.siteName}. `) : '';
            return (
              <article key={s.id} className={cx('a-card a-sub', s.handled && 'is-handled')}>
                <header className="a-sub-head">
                  <span className={cx('a-pill', `a-pill-${s.kind}`)}>{KIND_LABEL[s.kind]}</span>
                  {s.kind === 'prayer' && d.private === true && <span className="a-pill a-pill-ph">Private: pastors only</span>}
                  <span className="a-muted">{fmtStamp(s.created_at, tz)}</span>
                </header>
                <dl className="a-sub-data">
                  {Object.entries(d)
                    .filter(([k, v]) => FIELD_LABEL[k] && v !== '' && v !== false)
                    .map(([k, v]) => (
                      <div key={k} className={cx((k === 'message' || k === 'request') && 'is-long')}>
                        <dt>{FIELD_LABEL[k]}</dt>
                        <dd>{String(v)}</dd>
                      </div>
                    ))}
                </dl>
                <footer className="a-row a-row-wrap">
                  {wa && (
                    <a className="a-btn a-btn-default a-btn-sm" href={wa} target="_blank" rel="noopener noreferrer">
                      Reply on WhatsApp
                    </a>
                  )}
                  {email && (
                    <a className="a-btn a-btn-default a-btn-sm" href={`mailto:${email}`}>
                      Email
                    </a>
                  )}
                  <Btn small kind={s.handled ? 'ghost' : 'primary'} onClick={() => setHandled(s, !s.handled)}>
                    {s.handled ? 'Mark as new' : 'Mark as done'}
                  </Btn>
                  <Btn small kind="danger" onClick={() => remove(s)}>
                    Delete
                  </Btn>
                </footer>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}

/* ---------- History ---------- */

export function HistoryView({
  content,
  update,
  published,
  dirty,
}: ViewProps & { published: SiteContent | null; dirty: boolean }) {
  const [versions, setVersions] = useState<VersionMeta[] | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const tz = content.settings.timeZone;

  useEffect(() => {
    fetch('/api/admin/versions', { cache: 'no-store' })
      .then(async (r) => {
        const out = await r.json();
        if (!r.ok) throw new Error(out.error);
        setVersions(out.versions);
      })
      .catch((e) => {
        setError(e instanceof Error ? e.message : 'Could not load the history.');
        setVersions([]);
      });
  }, []);

  const restore = async (v: VersionMeta) => {
    if (!window.confirm('Copy this version into your draft? Check it in the preview, then Publish to put it live. Undo takes you back.')) return;
    setBusy(v.id);
    setError('');
    try {
      const res = await fetch(`/api/admin/versions?id=${encodeURIComponent(v.id)}`, { cache: 'no-store' });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error);
      update(() => normalizeContent(out.content));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not restore that version.');
    } finally {
      setBusy('');
    }
  };

  return (
    <>
      <ViewHead title="History" intro="Every time you publish, a copy is kept. Bring an old version back into your draft if something went wrong." />
      {published && dirty && (
        <div className="a-callout">
          <span>Want to throw away everything you changed since the last publish?</span>
          <Btn
            kind="danger"
            onClick={() => {
              if (window.confirm('Throw away all unpublished changes and go back to what is live now? Undo takes you back.')) update(() => published);
            }}
          >
            Discard unpublished changes
          </Btn>
        </div>
      )}
      {error && <p className="a-error">{error}</p>}
      {versions === null ? (
        <p className="a-muted">Loading…</p>
      ) : versions.length === 0 ? (
        <p className="a-empty">Nothing published yet.</p>
      ) : (
        <ol className="a-history">
          {versions.map((v, i) => (
            <li key={v.id} className="a-card">
              <div>
                <strong>{fmtStamp(v.created_at, tz)}</strong>
                {i === 0 && <span className="a-pill a-pill-live">Live now</span>}
                <span className="a-muted">
                  {v.note || 'No note'}
                  {v.published_by ? ` · ${v.published_by}` : ''}
                </span>
              </div>
              <Btn small onClick={() => restore(v)} disabled={!!busy}>
                {busy === v.id ? 'Restoring…' : 'Restore into draft'}
              </Btn>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

/* ---------- Team ---------- */

type RoleAdmin = { member_id: string; name: string; church_role: string; admin_access: 'auto' | 'revoked'; email: string; has_account: boolean };
const ROLE_ADMIN_LABEL: Record<string, string> = {
  pastor: 'Pastor / Coordinator',
  'vice-coordinator': 'Vice Coordinator',
  'church-admin': 'Church Administrator',
  'admin-leader': 'Administration Leader',
};

export function TeamView({ mode }: ViewProps & { mode: 'local' | 'supabase' }) {
  const [admins, setAdmins] = useState<{ email: string; added_at: string; added_by: string | null; super: boolean }[] | null>(null);
  const [roleAdmins, setRoleAdmins] = useState<RoleAdmin[]>([]);
  const [me, setMe] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/team', { cache: 'no-store' });
    const out = await res.json();
    if (!res.ok) {
      setError(out.error || 'Could not load the team.');
      setAdmins([]);
      return;
    }
    setAdmins(out.admins);
    setRoleAdmins(out.roleAdmins || []);
    setMe(out.me);
  }, []);

  useEffect(() => {
    if (mode === 'supabase') load();
  }, [load, mode]);

  if (mode === 'local') {
    return (
      <>
        <ViewHead title="Team" />
        <div className="a-card a-pad">
          <p>
            This copy of the site uses one shared admin password (set as <code>ADMIN_PASSWORD</code> on the server). Once Supabase is switched on,
            each admin signs in with their own email and you can add or remove people here.
          </p>
        </div>
      </>
    );
  }

  const add = async () => {
    setError('');
    setDone('');
    const res = await fetch('/api/admin/team', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email }) });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) return setError(out.error || 'Could not add them.');
    setDone(`${email} can now sign in. If they have no account yet, they choose “Create account” on the sign-in page using this email.`);
    setEmail('');
    load();
  };

  const remove = async (target: string) => {
    if (!window.confirm(`Remove ${target} as an admin? They will lose access straight away.`)) return;
    setError('');
    const res = await fetch(`/api/admin/team?email=${encodeURIComponent(target)}`, { method: 'DELETE' });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) return setError(out.error || 'Could not remove them.');
    load();
  };

  const iAmSuper = !!admins?.find((a) => a.email === me)?.super;
  const toggleSuper = async (target: string, value: boolean) => {
    const q = value
      ? `Make ${target} a superadmin? They will be able to add and remove admins, including you.`
      : `Take superadmin rights away from ${target}?`;
    if (!window.confirm(q)) return;
    setError('');
    const res = await fetch('/api/admin/team', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: target, super: value }) });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) return setError(out.error || 'Could not change that.');
    load();
  };

  const setAccess = async (r: RoleAdmin, on: boolean) => {
    const q = on
      ? `Give ${r.name} admin rights again? They can edit the website and manage the church register.`
      : `Take admin rights away from ${r.name}? They keep their role (${ROLE_ADMIN_LABEL[r.church_role] || r.church_role}) but lose access to the admin area straight away.`;
    if (!window.confirm(q)) return;
    setError('');
    const res = await fetch('/api/admin/team', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ memberId: r.member_id, access: on }) });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) return setError(out.error || 'Could not change that.');
    load();
  };

  return (
    <>
      <ViewHead
        title="Team"
        intro={
          iAmSuper
            ? 'People who can edit and publish the website. As a superadmin you add admins, make other superadmins, and give or take away anyone’s admin rights.'
            : 'People who can edit and publish the website. Only a superadmin can add or remove admins.'
        }
      />
      <div className="a-card a-pad">
        <h2 className="a-h2">Leadership admins</h2>
        <p className="a-muted">
          An approved Pastor, Vice Coordinator, Church Administrator or Administration Leader becomes an admin automatically when they sign in.
          {iAmSuper ? ' You can take that away from anyone, and give it back.' : ' Only a superadmin can take that away.'}
        </p>
        {roleAdmins.length === 0 ? (
          <p className="a-muted">Nobody holds one of these roles yet. Approve the role on a member’s profile (Members) or their join request.</p>
        ) : (
          <ul className="a-history">
            {roleAdmins.map((r) => {
              const isMe = !!r.email && r.email === me;
              const superRow = !!admins?.find((a) => a.email === r.email && a.super);
              return (
                <li key={r.member_id} className="a-card">
                  <div>
                    <strong>{r.name}</strong>
                    <span className="a-pill">{ROLE_ADMIN_LABEL[r.church_role] || r.church_role}</span>
                    {isMe && <span className="a-pill a-pill-live">You</span>}
                    {r.admin_access === 'revoked' ? (
                      <span className="a-pill a-pill-warn">Admin rights taken away</span>
                    ) : r.has_account ? (
                      <span className="a-pill a-pill-live">Admin</span>
                    ) : (
                      <span className="a-pill">Admin once they create an account</span>
                    )}
                    {r.email && <span className="a-muted">{r.email}</span>}
                  </div>
                  {iAmSuper && !isMe && !superRow && (
                    <div className="a-row">
                      {r.admin_access === 'revoked' ? (
                        <Btn small kind="primary" onClick={() => setAccess(r, true)}>
                          Give admin rights
                        </Btn>
                      ) : (
                        <Btn small kind="danger" onClick={() => setAccess(r, false)}>
                          Take away admin rights
                        </Btn>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {iAmSuper ? (
      <div className="a-card a-pad">
        <label className="a-label" htmlFor="new-admin">
          Add an admin by email
        </label>
        <div className="a-row">
          <input
            id="new-admin"
            className="a-input"
            type="email"
            placeholder="name@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && email) add();
            }}
          />
          <Btn kind="primary" onClick={add} disabled={!email}>
            Add
          </Btn>
        </div>
        {done && <p className="a-status-msg">{done}</p>}
        {error && <p className="a-error">{error}</p>}
      </div>
      ) : (
        error && <p className="a-error">{error}</p>
      )}
      <h2 className="a-h2">Admins added by email</h2>
      {admins === null ? (
        <p className="a-muted">Loading…</p>
      ) : (
        <ul className="a-history">
          {admins.map((a) => (
            <li key={a.email} className="a-card">
              <div>
                <strong>{a.email}</strong>
                {a.email === me && <span className="a-pill a-pill-live">You</span>}
                {a.super && <span className="a-pill">Superadmin</span>}
                <span className="a-muted">Added {fmtStamp(a.added_at)}{a.added_by ? ` by ${a.added_by}` : ''}</span>
              </div>
              {iAmSuper && a.email !== me && (
                <div className="a-row">
                  <Btn small kind="ghost" onClick={() => toggleSuper(a.email, !a.super)}>
                    {a.super ? 'Remove superadmin' : 'Make superadmin'}
                  </Btn>
                  <Btn small kind="danger" onClick={() => remove(a.email)}>
                    Remove
                  </Btn>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/* ---------- shared modal ---------- */

export function Modal({ title, children, onClose, wide }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="a-modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={cx('a-modal', wide && 'a-modal-wide')} role="dialog" aria-modal="true" aria-label={title}>
        <header className="a-modal-head">
          <h2 className="a-h2">{title}</h2>
          <button type="button" className="a-icon" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>
        <div className="a-modal-body">{children}</div>
      </div>
    </div>
  );
}
