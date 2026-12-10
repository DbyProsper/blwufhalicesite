'use client';

// The admin screen: menu, editor, live preview of the draft, autosave, undo and Publish.

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DraftInfo } from '@/lib/store/admin';
import type { SiteContent } from '@/lib/types';
import { supabaseBrowser } from '@/lib/supabase/browser';
import { cx, findPlaceholders } from '@/lib/util';
import { Btn, MediaCtx } from './fields';
import { MediaLibrary } from './MediaLibrary';
import { LeadersAdminView, LibraryView } from './views-content';
import { AnalyticsView, AttendanceView, DepartmentsView, FollowUpView, MembersView, ResponsesView, useChurchAlerts } from './views-church';
import {
  EventsView,
  GatheringsView,
  HistoryView,
  HomeView,
  InboxView,
  MessagesView,
  Modal,
  PagesView,
  PeopleView,
  PhotosView,
  SettingsView,
  TeamView,
  findUses,
  type Focus,
  type ViewId,
  type ViewProps,
} from './views';

type Props = {
  initial: DraftInfo;
  mode: 'local' | 'supabase';
  email: string;
  supabaseUrl: string;
  supabaseKey: string;
};

type SaveState = 'saved' | 'pending' | 'saving' | 'error' | 'conflict' | 'signed-out';

const NAV: { id: ViewId; label: string; icon: string; section?: string }[] = [
  { id: 'home', label: 'Home', icon: '⌂' },
  { id: 'message', label: 'Sunday message', icon: '✦', section: 'Website' },
  { id: 'gatherings', label: 'Gatherings', icon: '◷' },
  { id: 'events', label: 'Events', icon: '▦' },
  { id: 'pages', label: 'Pages & sections', icon: '▤' },
  { id: 'leaders', label: 'Leaders on the website', icon: '♛' },
  { id: 'people', label: 'Ministries & cells', icon: '◎' },
  { id: 'library', label: 'Videos & resources', icon: '▶' },
  { id: 'photos', label: 'Photos', icon: '▧' },
  { id: 'responses', label: 'Responses', icon: '✔', section: 'Church' },
  { id: 'inbox', label: 'Inbox', icon: '✉' },
  { id: 'members', label: 'Members', icon: '☷' },
  { id: 'attendance', label: 'Attendance', icon: '☑' },
  { id: 'followup', label: 'Follow-up', icon: '☎' },
  { id: 'analytics', label: 'Analytics', icon: '▲' },
  { id: 'departments', label: 'Leaders & departments', icon: '⚑' },
  { id: 'settings', label: 'Site settings', icon: '⚙', section: 'Admin' },
  { id: 'history', label: 'History', icon: '↺' },
  { id: 'team', label: 'Team', icon: '☺' },
];

/** JSON with sorted keys, so two copies of the same content always compare equal. */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable(o[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v) ?? 'null';
}

function changedSections(draft: SiteContent, live: SiteContent | null): string[] {
  if (!live) return ['Everything (first publish)'];
  const out: string[] = [];
  if (stable(draft.settings) !== stable(live.settings)) out.push('Site settings');
  const lists: [keyof SiteContent, string][] = [
    ['messages', 'Sunday messages'],
    ['gatherings', 'Gatherings'],
    ['events', 'Events'],
    ['ministries', 'Ministry teams'],
    ['cells', 'Cells'],
    ['leaders', 'Leaders'],
    ['videos', 'Videos'],
    ['resources', 'Department resources'],
  ];
  for (const [k, label] of lists) if (stable(draft[k]) !== stable(live[k])) out.push(label);
  for (const p of draft.pages) {
    const old = live.pages.find((x) => x.id === p.id);
    if (!old) out.push(`New page: ${p.title}`);
    else if (stable(p) !== stable(old)) out.push(`Page: ${p.title}`);
  }
  for (const p of live.pages) if (!draft.pages.some((x) => x.id === p.id)) out.push(`Deleted page: ${p.title}`);
  if (draft.pages.map((p) => p.id).join() !== live.pages.map((p) => p.id).join() && !out.some((s) => /page/i.test(s))) out.push('Page order');
  return out;
}

const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

export function AdminApp({ initial, mode, email, supabaseUrl, supabaseKey }: Props) {
  /* ----- content, undo and redo ----- */
  const [content, setContent] = useState<SiteContent>(initial.content);
  const contentRef = useRef(initial.content);
  const past = useRef<SiteContent[]>([]);
  const future = useRef<SiteContent[]>([]);
  const lastPush = useRef(0);
  const [, setHistoryTick] = useState(0);

  const commit = useCallback((next: SiteContent) => {
    contentRef.current = next;
    setContent(next);
    setHistoryTick((n) => n + 1);
  }, []);

  const update = useCallback(
    (fn: (c: SiteContent) => SiteContent) => {
      const prev = contentRef.current;
      const next = fn(prev);
      if (next === prev) return;
      const now = Date.now();
      // Typing in one field counts as one step.
      if (now - lastPush.current > 1000 || !past.current.length) {
        past.current.push(prev);
        if (past.current.length > 100) past.current.shift();
      }
      lastPush.current = now;
      future.current = [];
      commit(next);
    },
    [commit],
  );

  const undo = useCallback(() => {
    const prev = past.current.pop();
    if (!prev) return;
    future.current.push(contentRef.current);
    lastPush.current = 0;
    commit(prev);
  }, [commit]);

  const redo = useCallback(() => {
    const next = future.current.pop();
    if (!next) return;
    past.current.push(contentRef.current);
    lastPush.current = 0;
    commit(next);
  }, [commit]);

  /* ----- what is live ----- */
  const [published, setPublished] = useState<SiteContent | null>(initial.published);
  const [publishedAt, setPublishedAt] = useState<string | null>(initial.published_at);
  const publishedJson = useMemo(() => (published ? stable(published) : ''), [published]);
  const contentJson = useMemo(() => stable(content), [content]);
  const dirty = !published || contentJson !== publishedJson;
  const changes = useMemo(() => (dirty ? changedSections(content, published) : []), [dirty, content, published]);
  const placeholderCount = useMemo(() => findPlaceholders(content).length, [content]);

  /* ----- preview ----- */
  const frame = useRef<HTMLIFrameElement>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewMounted, setPreviewMounted] = useState(false);
  const [previewSrc, setPreviewSrc] = useState('/preview');
  const [previewPath, setPreviewPath] = useState('/');
  const previewPathRef = useRef('/');
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');

  useEffect(() => {
    if (window.matchMedia('(min-width: 1200px)').matches) {
      setPreviewOpen(true);
      setPreviewMounted(true);
    }
  }, []);

  const post = useCallback((msg: object) => {
    frame.current?.contentWindow?.postMessage(msg, window.location.origin);
  }, []);

  const refreshPreview = useCallback(() => post({ type: 'blw:refresh' }), [post]);

  const showInPreview = useCallback(
    (path: string, blockId?: string) => {
      const moving = path !== previewPathRef.current;
      if (!frame.current) {
        setPreviewSrc(`/preview${path === '/' ? '' : path}`);
        previewPathRef.current = path;
        return;
      }
      if (moving) post({ type: 'blw:navigate', path });
      if (blockId) window.setTimeout(() => post({ type: 'blw:scroll', id: blockId }), moving ? 1200 : 60);
    },
    [post],
  );

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow) return;
      if (e.data?.type === 'blw:preview-path' && typeof e.data.path === 'string') {
        previewPathRef.current = e.data.path;
        setPreviewPath(e.data.path);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const openPreview = () => {
    setPreviewMounted(true);
    setPreviewOpen(true);
  };

  /* ----- saving ----- */
  const base = useRef<string | null>(initial.updated_at);
  const savedJson = useRef(stable(initial.content));
  const savedContent = useRef(initial.content);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const saveStateRef = useRef<SaveState>('saved');
  const [saveError, setSaveError] = useState('');
  const [conflict, setConflict] = useState<{ updated_at: string; updated_by: string | null } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const inflight = useRef<Promise<boolean> | null>(null);

  const setState = (s: SaveState) => {
    saveStateRef.current = s;
    setSaveState(s);
  };

  const save = useCallback(
    async (force = false): Promise<boolean> => {
      window.clearTimeout(timer.current);
      while (inflight.current) await inflight.current;
      const snapshot = contentRef.current;
      const json = stable(snapshot);
      if (json === savedJson.current && !force) {
        setState('saved');
        return true;
      }
      setState('saving');
      const run = (async () => {
        try {
          const res = await fetch('/api/admin/content', {
            method: 'PUT',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ content: snapshot, base: base.current, force }),
          });
          const out = await res.json().catch(() => ({}));
          if (res.status === 409 && out.conflict) {
            setConflict(out.conflict);
            setState('conflict');
            return false;
          }
          if (res.status === 401) {
            setState('signed-out');
            return false;
          }
          if (!res.ok) throw new Error(out.error || 'Could not save.');
          base.current = out.updated_at;
          savedJson.current = json;
          savedContent.current = snapshot;
          setConflict(null);
          setSaveError('');
          setState(stable(contentRef.current) === json ? 'saved' : 'pending');
          refreshPreview();
          return true;
        } catch (e) {
          setSaveError(e instanceof Error ? e.message : 'Could not save.');
          setState('error');
          return false;
        }
      })();
      inflight.current = run;
      const ok = await run;
      inflight.current = null;
      return ok;
    },
    [refreshPreview],
  );

  useEffect(() => {
    if (contentJson === savedJson.current) return;
    if (saveStateRef.current === 'conflict' || saveStateRef.current === 'signed-out') return;
    if (saveStateRef.current !== 'saving') setState('pending');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void save(), 1200);
  }, [contentJson, save]);

  // Retry quietly after a network error.
  useEffect(() => {
    if (saveState !== 'error') return;
    const t = window.setTimeout(() => void save(), 8000);
    return () => window.clearTimeout(t);
  }, [saveState, save]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (saveStateRef.current !== 'saved') {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const loadLatest = async () => {
    const res = await fetch('/api/admin/content', { cache: 'no-store' });
    const out = (await res.json()) as DraftInfo & { error?: string };
    if (!res.ok) return setSaveError(out.error || 'Could not load.');
    past.current.push(contentRef.current); // undo brings your version back
    base.current = out.updated_at;
    savedJson.current = stable(out.content);
    savedContent.current = out.content;
    setPublished(out.published);
    setPublishedAt(out.published_at);
    setConflict(null);
    setState('saved');
    commit(out.content);
    refreshPreview();
  };

  /* ----- publish ----- */
  const [publishOpen, setPublishOpen] = useState(false);
  const [note, setNote] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState('');
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 6000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const publish = async () => {
    setPublishing(true);
    setPublishError('');
    try {
      if (!(await save())) throw new Error('Your latest changes could not be saved, so nothing was published.');
      const res = await fetch('/api/admin/publish', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ note }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || 'Could not publish.');
      setPublished(savedContent.current);
      setPublishedAt(out.published_at);
      setPublishOpen(false);
      setNote('');
      setToast('Published. The live site now shows your changes.');
    } catch (e) {
      setPublishError(e instanceof Error ? e.message : 'Could not publish.');
    } finally {
      setPublishing(false);
    }
  };

  /* ----- photo picker ----- */
  const [picker, setPicker] = useState<((src: string | null) => void) | null>(null);
  const media = useMemo(() => ({ pick: () => new Promise<string | null>((resolve) => setPicker(() => resolve)) }), []);
  const closePicker = (src: string | null) => {
    picker?.(src);
    setPicker(null);
  };

  /* ----- navigation ----- */
  const [view, setView] = useState<ViewId>('home');
  const alerts = useChurchAlerts(mode === 'supabase');
  const [focus, setFocus] = useState<Focus>({});
  const [focusKey, setFocusKey] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const main = useRef<HTMLElement>(null);

  const go = useCallback((v: ViewId, f: Focus = {}) => {
    setView(v);
    setFocus(f);
    setFocusKey((k) => k + 1);
    setMenuOpen(false);
    main.current?.scrollTo({ top: 0 });
  }, []);

  /* ----- inbox count ----- */
  const [inboxNew, setInboxNew] = useState<number | null>(null);
  useEffect(() => {
    fetch('/api/admin/submissions', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((out) => out && setInboxNew((out.submissions as { handled: boolean }[]).filter((s) => !s.handled).length))
      .catch(() => {});
  }, []);

  /* ----- keyboard ----- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const k = e.key.toLowerCase();
      if (k === 's') {
        e.preventDefault();
        void save();
      } else if (!isTyping(e.target) && k === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (!isTyping(e.target) && k === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [save, undo, redo]);

  const signOut = async () => {
    if (saveStateRef.current !== 'saved') await save();
    if (mode === 'supabase') await supabaseBrowser(supabaseUrl, supabaseKey).auth.signOut();
    else await fetch('/api/admin/session', { method: 'DELETE' });
    window.location.assign('/admin/login');
  };

  const props: ViewProps = { content, update, go, focus, showInPreview };
  const statusText: Record<SaveState, string> = {
    saved: 'All changes saved',
    pending: 'Unsaved changes…',
    saving: 'Saving…',
    error: 'Not saved: retrying',
    conflict: 'Not saved: see above',
    'signed-out': 'Not saved: signed out',
  };

  return (
    <MediaCtx.Provider value={media}>
      <div className={cx('a-app', previewOpen && 'has-preview', menuOpen && 'menu-open')}>
        <aside className="a-side">
          <div className="a-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={content.settings.logo.src || '/images/blw-campus-crest.jpg'} alt="" />
            <div>
              <strong>{content.settings.shortName || 'BLW'}</strong>
              <span>Website admin</span>
            </div>
            <button type="button" className="a-icon a-menu-close" onClick={() => setMenuOpen(false)} aria-label="Close menu">
              ✕
            </button>
          </div>
          <nav className="a-nav" aria-label="Admin">
            {NAV.filter((n) => mode === 'supabase' || !['responses', 'members', 'attendance', 'followup', 'analytics', 'departments'].includes(n.id)).map((n) => (
              <Fragment key={n.id}>
                {n.section && <span className="a-nav-section">{n.section}</span>}
                <button type="button" className={cx('a-nav-item', view === n.id && 'is-active')} onClick={() => go(n.id)}>
                  <span className="a-nav-icon" aria-hidden="true">
                    {n.icon}
                  </span>
                  {n.label}
                  {n.id === 'inbox' && !!inboxNew && <span className="a-badge">{inboxNew}</span>}
                  {n.id === 'responses' && !!alerts.unread && <span className="a-badge">{alerts.unread}</span>}
                </button>
              </Fragment>
            ))}
          </nav>
          <div className="a-side-foot">
            <a href="/" target="_blank" rel="noopener noreferrer" className="a-side-link">
              View live site ↗
            </a>
            <span className="a-muted a-me" title={email}>
              {mode === 'local' ? 'Signed in with the admin password' : email}
            </span>
            <Btn small kind="ghost" onClick={signOut}>
              Sign out
            </Btn>
          </div>
        </aside>
        <div className="a-scrim" onClick={() => setMenuOpen(false)} aria-hidden="true" />

        <div className="a-work">
          <div className="a-top">
            <button type="button" className="a-icon a-menu-btn" onClick={() => setMenuOpen(true)} aria-label="Open menu">
              ☰
            </button>
            <span className={cx('a-save', `is-${saveState}`)} role="status">
              <span className="a-save-dot" aria-hidden="true" />
              {statusText[saveState]}
            </span>
            <div className="a-top-actions">
              <button type="button" className="a-icon" onClick={undo} disabled={!past.current.length} title="Undo (Ctrl+Z)">
                ↶
              </button>
              <button type="button" className="a-icon" onClick={redo} disabled={!future.current.length} title="Redo (Ctrl+Shift+Z)">
                ↷
              </button>
              <Btn kind="ghost" onClick={() => (previewOpen ? setPreviewOpen(false) : openPreview())}>
                {previewOpen ? 'Hide preview' : 'Preview'}
              </Btn>
              <Btn kind="primary" onClick={() => setPublishOpen(true)} disabled={!dirty}>
                {dirty ? 'Publish' : 'Published ✓'}
              </Btn>
            </div>
          </div>

          {saveState === 'conflict' && conflict && (
            <div className="a-banner is-warn">
              <span>
                {conflict.updated_by || 'Another admin'} saved changes at {new Date(conflict.updated_at).toLocaleTimeString()} while you were editing. Your
                latest edits are not saved yet.
              </span>
              <div className="a-row">
                <Btn small onClick={loadLatest}>
                  Load their version
                </Btn>
                <Btn small kind="danger" onClick={() => void save(true)}>
                  Keep mine (replace theirs)
                </Btn>
              </div>
            </div>
          )}
          {saveState === 'signed-out' && (
            <div className="a-banner is-warn">
              <span>You were signed out, so your latest changes are not saved. Sign in again in a new tab, then come back and press Try again.</span>
              <div className="a-row">
                <a className="a-btn a-btn-default a-btn-sm" href="/admin/login" target="_blank" rel="noopener">
                  Sign in
                </a>
                <Btn small kind="primary" onClick={() => void save()}>
                  Try again
                </Btn>
              </div>
            </div>
          )}
          {saveState === 'error' && saveError && <div className="a-banner is-warn">{saveError}</div>}

          <main className="a-main" ref={main}>
            <div className="a-main-inner" key={`${view}-${focusKey}`}>
              {view === 'home' && (
                <HomeView
                  {...props}
                  dirty={dirty}
                  changes={changes}
                  publishedAt={publishedAt}
                  onPublish={() => setPublishOpen(true)}
                  onPreview={openPreview}
                  inboxNew={inboxNew}
                />
              )}
              {view === 'message' && <MessagesView {...props} />}
              {view === 'gatherings' && <GatheringsView {...props} />}
              {view === 'events' && <EventsView {...props} />}
              {view === 'pages' && <PagesView {...props} />}
              {view === 'people' && <PeopleView {...props} />}
              {view === 'photos' && <PhotosView {...props} />}
              {view === 'inbox' && <InboxView {...props} onCount={setInboxNew} />}
              {view === 'settings' && <SettingsView {...props} />}
              {view === 'history' && <HistoryView {...props} published={published} dirty={dirty} />}
              {view === 'team' && <TeamView {...props} mode={mode} />}
              {view === 'leaders' && <LeadersAdminView {...props} />}
              {view === 'library' && <LibraryView {...props} />}
              {view === 'responses' && <ResponsesView {...props} onSeen={alerts.refresh} />}
              {view === 'members' && <MembersView {...props} />}
              {view === 'attendance' && <AttendanceView {...props} />}
              {view === 'followup' && <FollowUpView {...props} />}
              {view === 'analytics' && <AnalyticsView {...props} />}
              {view === 'departments' && <DepartmentsView {...props} />}
            </div>
          </main>
        </div>

        {previewMounted && (
          <section className={cx('a-preview', previewOpen && 'is-open', `is-${device}`)} aria-label="Preview of your draft">
            <div className="a-preview-bar">
              <strong>Preview</strong>
              <span className="a-muted a-preview-path">{previewPath}</span>
              <div className="a-seg" role="group" aria-label="Screen size">
                <button type="button" className={cx(device === 'desktop' && 'is-active')} onClick={() => setDevice('desktop')}>
                  Computer
                </button>
                <button type="button" className={cx(device === 'mobile' && 'is-active')} onClick={() => setDevice('mobile')}>
                  Phone
                </button>
              </div>
              <button type="button" className="a-icon" title="Reload preview" onClick={refreshPreview}>
                ⟳
              </button>
              <a className="a-icon" href={`/preview${previewPath === '/' ? '' : previewPath}`} target="_blank" rel="noopener" title="Open in a new tab">
                ↗
              </a>
              <button type="button" className="a-icon" title="Close preview" onClick={() => setPreviewOpen(false)}>
                ✕
              </button>
            </div>
            <div className="a-preview-stage">
              <iframe ref={frame} src={previewSrc} title="Preview of your draft" />
            </div>
          </section>
        )}

        {publishOpen && (
          <Modal title="Publish to the live site" onClose={() => !publishing && setPublishOpen(false)}>
            <p>Everyone who visits the website will see this version straight away.</p>
            {changes.length > 0 && (
              <>
                <p className="a-label">What changed</p>
                <ul className="a-changes">
                  {changes.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </>
            )}
            {placeholderCount > 0 && (
              <p className="a-callout a-callout-soft">
                {placeholderCount} placeholder{placeholderCount === 1 ? ' is' : 's are'} still in [brackets]. They will be hidden on the live site, so it is
                safe to publish. You can fill them in later.
              </p>
            )}
            <label className="a-label" htmlFor="publish-note">
              Note for the history (optional)
            </label>
            <input
              id="publish-note"
              className="a-input"
              placeholder="e.g. Sunday message for 7 December"
              value={note}
              maxLength={200}
              onChange={(e) => setNote(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !publishing) void publish();
              }}
            />
            {publishError && <p className="a-error">{publishError}</p>}
            <div className="a-modal-actions">
              <Btn kind="ghost" onClick={() => setPublishOpen(false)} disabled={publishing}>
                Cancel
              </Btn>
              <Btn
                kind="ghost"
                onClick={() => {
                  setPublishOpen(false);
                  openPreview();
                }}
                disabled={publishing}
              >
                Check the preview first
              </Btn>
              <Btn kind="primary" onClick={() => void publish()} disabled={publishing}>
                {publishing ? 'Publishing…' : 'Publish now'}
              </Btn>
            </div>
          </Modal>
        )}

        {picker && (
          <Modal title="Choose a photo" onClose={() => closePicker(null)} wide>
            <MediaLibrary onPick={(src) => closePicker(src)} usedIn={(src) => findUses(contentRef.current, src)} />
          </Modal>
        )}

        {toast && (
          <div className="a-toast" role="status">
            {toast}
            <a href="/" target="_blank" rel="noopener noreferrer">
              View site ↗
            </a>
          </div>
        )}
      </div>
    </MediaCtx.Provider>
  );
}
