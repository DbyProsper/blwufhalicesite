'use client';

// Church admin screens: responses (with live alerts), members, attendance, follow-up,
// analytics and departments. They read and write Supabase straight from the browser;
// row-level security only lets admins through.

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DEPTS, ROLES, deptName, errText, roleLabel, sb, telLink } from '@/lib/members';
import { downloadCsv, downloadPdf } from '@/lib/pdf';
import { cx, whatsappLink } from '@/lib/util';
import { Btn, ImageControl } from './fields';
import { Modal, ViewHead, type ViewProps } from './views';

type Row = {
  id: string;
  user_id: string | null;
  first_name: string;
  surname: string;
  phone: string;
  whatsapp: string;
  student_email: string;
  personal_email: string;
  residence: string;
  degree: string;
  year_level: string;
  foundation_school: string;
  church_role: string;
  role_status: string;
  position: string | null;
  lead_dept: string | null;
  photo: string;
  followup_status: string;
  followup_note: string;
  source: string;
  created_at: string;
  last_attended: string | null;
  first_attended: string | null;
  times_attended: number;
  has_account: boolean;
  account_email: string | null;
};

const name = (m: { first_name: string; surname: string }) => `${m.first_name} ${m.surname}`.trim();
const fmtDay = (d: string | null | undefined) =>
  d ? new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—';
const fmtWhen = (d: string) => new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function NeedsDb() {
  return (
    <div className="a-card a-pad">
      <p>This needs the Supabase database. It is switched off in this copy of the site.</p>
    </div>
  );
}

export function Contact({ m }: { m: { phone: string; whatsapp?: string; first_name: string } }) {
  const tel = telLink(m.phone);
  const wa = whatsappLink(m.whatsapp || m.phone, `Hi ${m.first_name}, this is BLW UFH Alice. `);
  return (
    <span className="a-row a-contact">
      {tel && (
        <a className="a-btn a-btn-default a-btn-sm" href={tel}>
          ☎ Call
        </a>
      )}
      {wa && (
        <a className="a-btn a-btn-default a-btn-sm a-btn-wa" href={wa} target="_blank" rel="noopener noreferrer">
          WhatsApp
        </a>
      )}
    </span>
  );
}

/* =================================================================== */
/* live alerts: unread counts + browser notifications                  */
/* =================================================================== */

export function useChurchAlerts(enabled: boolean) {
  const [unread, setUnread] = useState(0);
  const count = useCallback(async () => {
    const c = sb();
    if (!c || !enabled) return;
    const q = (t: string) => c.from(t).select('id', { count: 'exact', head: true }).eq('read', false);
    const [a, b, d] = await Promise.all([q('rsvps'), q('event_registrations'), q('join_requests')]);
    setUnread((a.count ?? 0) + (b.count ?? 0) + (d.count ?? 0));
  }, [enabled]);

  useEffect(() => {
    const c = sb();
    if (!c || !enabled) return;
    void count();
    const notify = (title: string, body: string) => {
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted' && document.visibilityState !== 'visible') {
        try {
          new Notification(title, { body, icon: '/images/blw-campus-crest.jpg', tag: 'blw-admin' });
        } catch {}
      }
    };
    const ch = c
      .channel('admin-alerts')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'rsvps' }, (p) => {
        const r = p.new as { kind: string; gathering_name: string };
        notify(r.kind === 'remind' ? 'Reminder request' : 'Someone is coming!', `${r.gathering_name}: ${r.kind === 'remind' ? 'please remind me' : 'I will be there'}`);
        void count();
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'event_registrations' }, (p) => {
        notify('New event registration', String((p.new as { event_title: string }).event_title || 'An event'));
        void count();
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'join_requests' }, (p) => {
        notify('Department join request', deptName(String((p.new as { dept: string }).dept)));
        void count();
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'rsvps' }, () => void count())
      .subscribe();
    const t = window.setInterval(count, 120_000);
    return () => {
      window.clearInterval(t);
      void c.removeChannel(ch);
    };
  }, [count, enabled]);

  return { unread, refresh: count };
}

function NotifyToggle() {
  const [perm, setPerm] = useState<string>(() => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission));
  if (perm === 'unsupported') return null;
  if (perm === 'granted') return <span className="a-pill a-pill-live">Alerts on</span>;
  return (
    <Btn small onClick={async () => setPerm(await Notification.requestPermission())} disabled={perm === 'denied'}>
      {perm === 'denied' ? 'Alerts blocked in browser settings' : '🔔 Turn on alerts'}
    </Btn>
  );
}

/* =================================================================== */
/* Responses                                                           */
/* =================================================================== */

type Rsvp = { id: string; member_id: string; gathering_id: string; gathering_name: string; service_date: string; kind: string; read: boolean; created_at: string };
type Reg = { id: string; member_id: string; event_id: string; event_title: string; event_date: string | null; answer: string; read: boolean; created_at: string };
type Join = { id: string; member_id: string; dept: string; message: string; status: string; read: boolean; created_at: string };

export function ResponsesView({ content, onSeen }: ViewProps & { onSeen: () => void }) {
  const [tab, setTab] = useState<'rsvp' | 'events' | 'join'>('rsvp');
  const [rsvps, setRsvps] = useState<Rsvp[] | null>(null);
  const [regs, setRegs] = useState<Reg[]>([]);
  const [joins, setJoins] = useState<Join[]>([]);
  const [people, setPeople] = useState<Record<string, Row>>({});
  const [filter, setFilter] = useState('upcoming');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const c = sb();
    if (!c) return;
    const since = new Date(Date.now() - 120 * 86400000).toISOString().slice(0, 10);
    const [a, b, d, m] = await Promise.all([
      c.from('rsvps').select('*').gte('service_date', since).order('service_date', { ascending: false }).order('created_at', { ascending: false }).limit(2000),
      c.from('event_registrations').select('*').order('created_at', { ascending: false }).limit(2000),
      c.from('join_requests').select('*').order('created_at', { ascending: false }).limit(500),
      c.rpc('admin_members'),
    ]);
    if (a.error || m.error) setError(errText(a.error || m.error));
    setRsvps((a.data as Rsvp[]) ?? []);
    setRegs((b.data as Reg[]) ?? []);
    setJoins((d.data as Join[]) ?? []);
    setPeople(Object.fromEntries(((m.data as Row[]) ?? []).map((r) => [r.id, r])));
  }, []);

  useEffect(() => {
    void load();
    const c = sb();
    if (!c) return;
    const ch = c
      .channel('responses-view')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rsvps' }, () => void load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'event_registrations' }, () => void load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'join_requests' }, () => void load())
      .subscribe();
    return () => void c.removeChannel(ch);
  }, [load]);

  // Opening a tab marks what it shows as read.
  useEffect(() => {
    const c = sb();
    if (!c || rsvps === null) return;
    const table = tab === 'rsvp' ? 'rsvps' : tab === 'events' ? 'event_registrations' : 'join_requests';
    const list: { id: string; read: boolean }[] = tab === 'rsvp' ? rsvps : tab === 'events' ? regs : joins;
    const ids = list.filter((x) => !x.read).map((x) => x.id);
    if (!ids.length) return;
    const t = window.setTimeout(async () => {
      await c.from(table).update({ read: true }).in('id', ids);
      onSeen();
    }, 1500);
    return () => window.clearTimeout(t);
  }, [tab, rsvps, regs, joins, onSeen]);

  if (!sb()) return <NeedsDb />;
  const today = new Date().toISOString().slice(0, 10);
  const who = (id: string) => people[id];

  // Group RSVPs by gathering + date.
  const groups = new Map<string, Rsvp[]>();
  for (const r of rsvps ?? []) {
    if (filter === 'upcoming' && r.service_date < today) continue;
    if (filter === 'past' && r.service_date >= today) continue;
    const k = `${r.service_date}|${r.gathering_id}`;
    groups.set(k, [...(groups.get(k) || []), r]);
  }
  const evGroups = new Map<string, Reg[]>();
  for (const r of regs) evGroups.set(r.event_id, [...(evGroups.get(r.event_id) || []), r]);

  const unread = (l: { read: boolean }[]) => l.filter((x) => !x.read).length;

  const rsvpPdf = (list: Rsvp[]) => {
    const coming = list.filter((r) => r.kind === 'attending');
    const remind = list.filter((r) => r.kind === 'remind');
    const row = (r: Rsvp) => {
      const p = who(r.member_id);
      return [p ? name(p) : '—', p?.phone || '', p?.residence || '', fmtWhen(r.created_at)];
    };
    return downloadPdf({
      title: `${list[0].gathering_name}: responses`,
      subtitle: fmtDay(list[0].service_date),
      facts: [
        ['“I will be there!”', String(coming.length)],
        ['“Please remind me”', String(remind.length)],
      ],
      head: ['Name', 'Contact', 'Residence', 'Responded'],
      rows: coming.map(row),
      more: [{ heading: 'Asked for a reminder', head: ['Name', 'Contact', 'Residence', 'Responded'], rows: remind.map(row) }],
      filename: `responses-${list[0].gathering_name}-${list[0].service_date}`,
    });
  };

  const eventPdf = (list: Reg[]) => {
    const ev = content.events.find((e) => e.id === list[0].event_id);
    return downloadPdf({
      title: `${list[0].event_title}: registrations`,
      subtitle: ev?.date ? fmtDay(ev.date) : undefined,
      facts: [
        ['Registered', String(list.length)],
        ...(ev?.registration?.capacity ? ([['Places', String(ev.registration.capacity)]] as [string, string][]) : []),
      ],
      head: ['#', 'Name', 'Contact', 'Residence', 'Year', ev?.registration?.question || 'Answer', 'Registered'],
      rows: list
        .slice()
        .reverse()
        .map((r, i) => {
          const p = who(r.member_id);
          return [i + 1, p ? name(p) : '—', p?.phone || '', p?.residence || '', p?.year_level || '', r.answer, fmtWhen(r.created_at)];
        }),
      filename: `registrations-${list[0].event_title}`,
      landscape: true,
    });
  };

  return (
    <>
      <ViewHead title="Responses" intro="“I will be there!”, “Please remind me”, event registrations and department join requests. New ones arrive here live.">
        <NotifyToggle />
      </ViewHead>
      <div className="a-tabs" role="tablist">
        {(
          [
            ['rsvp', 'Gatherings', unread(rsvps ?? [])],
            ['events', 'Event registrations', unread(regs)],
            ['join', 'Join requests', unread(joins)],
          ] as const
        ).map(([id, label, n]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={cx('a-tab', tab === id && 'is-active')} onClick={() => setTab(id)}>
            {label} {n > 0 && <span className="a-badge">{n}</span>}
          </button>
        ))}
      </div>
      {error && <p className="a-error">{error}</p>}
      {rsvps === null ? (
        <p className="a-muted">Loading…</p>
      ) : tab === 'rsvp' ? (
        <>
          <div className="a-row a-filters">
            <select className="a-input a-input-auto" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Which gatherings">
              <option value="upcoming">Upcoming</option>
              <option value="past">Past</option>
              <option value="all">All (last 4 months)</option>
            </select>
          </div>
          {!groups.size && <p className="a-muted a-pad">No responses here yet.</p>}
          {[...groups.entries()].map(([k, list]) => {
            const coming = list.filter((r) => r.kind === 'attending');
            const remind = list.filter((r) => r.kind === 'remind');
            return (
              <section key={k} className="a-card a-pad a-resp">
                <header className="a-resp-head">
                  <div>
                    <strong>{list[0].gathering_name}</strong>
                    <span className="a-muted">{fmtDay(list[0].service_date)}</span>
                  </div>
                  <div className="a-row">
                    <span className="a-pill a-pill-live">{coming.length} coming</span>
                    <span className="a-pill">{remind.length} reminders</span>
                    <Btn small onClick={() => void rsvpPdf(list)}>
                      PDF
                    </Btn>
                  </div>
                </header>
                <ul className="a-people">
                  {list.map((r) => {
                    const p = who(r.member_id);
                    return (
                      <li key={r.id} className={cx(!r.read && 'is-new')}>
                        <div>
                          <strong>{p ? name(p) : 'Removed person'}</strong>
                          <span className="a-muted">
                            {r.kind === 'remind' ? 'Remind me' : 'I will be there'} · {fmtWhen(r.created_at)}
                            {p?.residence ? ` · ${p.residence}` : ''}
                          </span>
                        </div>
                        {p && <Contact m={p} />}
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </>
      ) : tab === 'events' ? (
        <>
          {!evGroups.size && <p className="a-muted a-pad">No registrations yet. Switch registration on for an event under Events.</p>}
          {[...evGroups.values()].map((list) => (
            <section key={list[0].event_id} className="a-card a-pad a-resp">
              <header className="a-resp-head">
                <div>
                  <strong>{list[0].event_title}</strong>
                  <span className="a-muted">{list[0].event_date ? fmtDay(list[0].event_date) : 'Date to be announced'}</span>
                </div>
                <div className="a-row">
                  <span className="a-pill a-pill-live">{list.length} registered</span>
                  <Btn small onClick={() => void eventPdf(list)}>
                    PDF
                  </Btn>
                  <Btn
                    small
                    kind="ghost"
                    onClick={() =>
                      downloadCsv(
                        `registrations-${list[0].event_title}`,
                        ['Name', 'Contact', 'WhatsApp', 'Residence', 'Year', 'Answer', 'Registered'],
                        list.map((r) => {
                          const p = who(r.member_id);
                          return [p ? name(p) : '', p?.phone || '', p?.whatsapp || '', p?.residence || '', p?.year_level || '', r.answer, r.created_at];
                        }),
                      )
                    }
                  >
                    CSV
                  </Btn>
                </div>
              </header>
              <ul className="a-people">
                {list.map((r) => {
                  const p = who(r.member_id);
                  return (
                    <li key={r.id} className={cx(!r.read && 'is-new')}>
                      <div>
                        <strong>{p ? name(p) : 'Removed person'}</strong>
                        <span className="a-muted">
                          {fmtWhen(r.created_at)}
                          {r.answer ? ` · “${r.answer}”` : ''}
                        </span>
                      </div>
                      {p && <Contact m={p} />}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </>
      ) : (
        <section className="a-card a-pad">
          <p className="a-muted">Department leaders accept or decline these from their own account page. You can see them all here.</p>
          {!joins.length && <p className="a-muted">No join requests yet.</p>}
          <ul className="a-people">
            {joins.map((j) => {
              const p = who(j.member_id);
              return (
                <li key={j.id} className={cx(!j.read && 'is-new')}>
                  <div>
                    <strong>{p ? name(p) : 'Removed person'}</strong>
                    <span className="a-muted">
                      {deptName(j.dept)} · {j.status} · {fmtWhen(j.created_at)}
                    </span>
                    {j.message && <span className="a-quote">“{j.message}”</span>}
                  </div>
                  <div className="a-row">
                    {p && <Contact m={p} />}
                    {j.status === 'new' && (
                      <>
                        <Btn
                          small
                          kind="primary"
                          onClick={async () => {
                            const { error: e } = (await sb()?.rpc('handle_join_request', { p_id: j.id, p_accept: true })) ?? {};
                            if (e) setError(errText(e));
                            void load();
                          }}
                        >
                          Accept
                        </Btn>
                        <Btn
                          small
                          kind="ghost"
                          onClick={async () => {
                            const { error: e } = (await sb()?.rpc('handle_join_request', { p_id: j.id, p_accept: false })) ?? {};
                            if (e) setError(errText(e));
                            void load();
                          }}
                        >
                          Decline
                        </Btn>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}

/* =================================================================== */
/* Members                                                             */
/* =================================================================== */

function useMembers() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    const { data, error: e } = (await sb()?.rpc('admin_members')) ?? {};
    if (e) setError(errText(e));
    setRows(((data as Row[]) ?? []).sort((a, b) => name(a).localeCompare(name(b))));
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return { rows, error, load, setError };
}

const FS_LABEL: Record<string, string> = { yes: 'Graduated', 'in-progress': 'In progress', no: 'Not yet', '': '—' };

export function MembersView(_: ViewProps) {
  const { rows, error, load, setError } = useMembers();
  const [q, setQ] = useState('');
  const [role, setRole] = useState('all');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [edit, setEdit] = useState<Row | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!sb()) return <NeedsDb />;
  const shown = (rows ?? []).filter((m) => {
    if (role === 'pending' && m.role_status !== 'pending') return false;
    if (role === 'accounts' && !m.has_account) return false;
    if (role === 'leaders' && !['pastor', 'vice-coordinator', 'church-admin', 'admin-leader', 'dept-leader', 'cell-leader'].includes(m.church_role) && !m.position) return false;
    if (!['all', 'pending', 'accounts', 'leaders'].includes(role) && m.church_role !== role) return false;
    if (!q) return true;
    const s = q.toLowerCase();
    return [name(m), m.phone, m.residence, m.degree, m.student_email, m.account_email || ''].some((v) => v.toLowerCase().includes(s));
  });
  const pending = (rows ?? []).filter((m) => m.role_status === 'pending').length;
  const allSel = shown.length > 0 && shown.every((m) => sel.has(m.id));

  const toggle = (id: string) =>
    setSel((cur) => {
      const n = new Set(cur);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const exportRows = (list: Row[]) =>
    list.map((m) => [name(m), m.phone, m.whatsapp, m.residence, m.degree, m.year_level, FS_LABEL[m.foundation_school] ?? '', roleLabel(m.church_role), fmtDay(m.last_attended), m.times_attended]);
  const head = ['Name', 'Contact', 'WhatsApp', 'Residence', 'Degree', 'Year', 'Foundation School', 'Role', 'Last attended', 'Times'];

  return (
    <>
      <ViewHead title="Members" intro="Everyone the church has on record: accounts, people who marked attendance or responded, and people ushers added.">
        <Btn small onClick={() => void downloadPdf({ title: 'Members', facts: [['People', String(shown.length)]], head, rows: exportRows(shown), filename: 'members', landscape: true })}>
          PDF
        </Btn>
        <Btn small kind="ghost" onClick={() => downloadCsv('members', head, exportRows(shown))}>
          CSV
        </Btn>
      </ViewHead>
      <div className="a-row a-filters">
        <input className="a-input" type="search" placeholder="Search name, number, residence…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search members" />
        <select className="a-input a-input-auto" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Filter">
          <option value="all">Everyone ({rows?.length ?? 0})</option>
          <option value="pending">Roles to confirm ({pending})</option>
          <option value="accounts">Has an account</option>
          <option value="leaders">Leaders</option>
          {ROLES.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
      </div>
      {error && <p className="a-error">{error}</p>}
      {sel.size > 0 && (
        <div className="a-banner a-bulk">
          <span>{sel.size} selected</span>
          <div className="a-row">
            <Btn small kind="ghost" onClick={() => setSel(new Set())}>
              Clear
            </Btn>
            <Btn small kind="danger" onClick={() => setConfirmDel(true)}>
              Delete {sel.size}
            </Btn>
          </div>
        </div>
      )}
      {rows === null ? (
        <p className="a-muted">Loading…</p>
      ) : (
        <>
          <label className="a-check a-selall">
            <input type="checkbox" checked={allSel} onChange={() => setSel(allSel ? new Set() : new Set(shown.map((m) => m.id)))} /> Select all shown ({shown.length})
          </label>
          <div className="a-member-grid">
            {shown.map((m) => (
              <article key={m.id} className={cx('a-card a-member', sel.has(m.id) && 'is-sel')}>
                <header>
                  <input type="checkbox" checked={sel.has(m.id)} onChange={() => toggle(m.id)} aria-label={`Select ${name(m)}`} />
                  <span className="a-avatar">{(m.first_name[0] || '?') + (m.surname[0] || '')}</span>
                  <div>
                    <strong>{name(m)}</strong>
                    <span className="a-muted">
                      {roleLabel(m.church_role)}
                      {m.role_status === 'pending' && ' (to confirm)'}
                      {m.position === 'pastor' && ' · Pastor'}
                      {m.position === 'vice' && ' · Vice'}
                    </span>
                  </div>
                </header>
                <dl className="a-facts">
                  {m.residence && (
                    <>
                      <dt>Residence</dt>
                      <dd>{m.residence}</dd>
                    </>
                  )}
                  {(m.degree || m.year_level) && (
                    <>
                      <dt>Studies</dt>
                      <dd>{[m.degree, m.year_level].filter(Boolean).join(', ')}</dd>
                    </>
                  )}
                  <dt>Foundation School</dt>
                  <dd>{FS_LABEL[m.foundation_school] ?? '—'}</dd>
                  <dt>Attended</dt>
                  <dd>
                    {m.times_attended}× · last {fmtDay(m.last_attended)}
                  </dd>
                </dl>
                <footer className="a-row">
                  <Contact m={m} />
                  {m.role_status === 'pending' && (
                    <Btn
                      small
                      kind="primary"
                      onClick={async () => {
                        const { error: e } = (await sb()?.from('members').update({ role_status: 'approved' }).eq('id', m.id)) ?? {};
                        if (e) setError(errText(e));
                        void load();
                      }}
                    >
                      Confirm role
                    </Btn>
                  )}
                  <Btn small kind="ghost" onClick={() => setEdit(m)}>
                    Edit
                  </Btn>
                </footer>
              </article>
            ))}
          </div>
          {!shown.length && <p className="a-muted a-pad">No one matches.</p>}
        </>
      )}

      {edit && <EditMember m={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); void load(); }} />}

      {confirmDel && (
        <Modal title={`Delete ${sel.size} ${sel.size === 1 ? 'person' : 'people'}?`} onClose={() => setConfirmDel(false)}>
          <p>
            This permanently deletes their record, attendance, responses and saved items. Their sign-in account is also removed. It cannot be undone.
          </p>
          <ul className="a-del-list">
            {(rows ?? [])
              .filter((m) => sel.has(m.id))
              .slice(0, 12)
              .map((m) => (
                <li key={m.id}>{name(m)}</li>
              ))}
            {sel.size > 12 && <li>…and {sel.size - 12} more</li>}
          </ul>
          <div className="a-row">
            <Btn kind="ghost" onClick={() => setConfirmDel(false)}>
              Cancel
            </Btn>
            <Btn
              kind="danger"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const { error: e } = (await sb()?.rpc('admin_delete_members', { p_ids: [...sel] })) ?? {};
                setBusy(false);
                if (e) setError(errText(e));
                setConfirmDel(false);
                setSel(new Set());
                void load();
              }}
            >
              {busy ? 'Deleting…' : 'Delete permanently'}
            </Btn>
          </div>
        </Modal>
      )}
    </>
  );
}

function EditMember({ m, onClose, onSaved }: { m: Row; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState(m);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof Row, val: string) => setV((cur) => ({ ...cur, [k]: val }));
  const input = (k: keyof Row, label: string, type = 'text') => (
    <label className="a-field">
      <span className="a-label">{label}</span>
      <input className="a-input" type={type} value={String(v[k] ?? '')} onChange={(e) => set(k, e.target.value)} />
    </label>
  );
  return (
    <Modal title={`Edit ${name(m)}`} onClose={onClose} wide>
      <div className="a-grid2">
        {input('first_name', 'Name')}
        {input('surname', 'Surname')}
        {input('phone', 'Contact number', 'tel')}
        {input('whatsapp', 'WhatsApp', 'tel')}
        {input('student_email', 'Student email', 'email')}
        {input('personal_email', 'Personal email', 'email')}
        {input('residence', 'Residence')}
        {input('degree', 'Degree')}
        {input('year_level', 'Year of study')}
        <label className="a-field">
          <span className="a-label">Foundation School</span>
          <select className="a-input" value={v.foundation_school} onChange={(e) => set('foundation_school', e.target.value)}>
            <option value="">—</option>
            <option value="yes">Graduated</option>
            <option value="in-progress">In progress</option>
            <option value="no">Not yet</option>
          </select>
        </label>
        <label className="a-field">
          <span className="a-label">Church role</span>
          <select className="a-input" value={v.church_role} onChange={(e) => set('church_role', e.target.value)}>
            {ROLES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
        <label className="a-field">
          <span className="a-label">Role confirmed?</span>
          <select className="a-input" value={v.role_status} onChange={(e) => set('role_status', e.target.value)}>
            <option value="approved">Confirmed</option>
            <option value="pending">Waiting</option>
          </select>
        </label>
      </div>
      {error && <p className="a-error">{error}</p>}
      <div className="a-row">
        <Btn kind="ghost" onClick={onClose}>
          Cancel
        </Btn>
        <Btn
          kind="primary"
          disabled={busy || !v.first_name.trim()}
          onClick={async () => {
            setBusy(true);
            const patch = {
              first_name: v.first_name.trim(),
              surname: v.surname.trim(),
              phone: v.phone.trim(),
              whatsapp: v.whatsapp.trim(),
              student_email: v.student_email.trim(),
              personal_email: v.personal_email.trim(),
              residence: v.residence.trim(),
              degree: v.degree.trim(),
              year_level: v.year_level.trim(),
              foundation_school: v.foundation_school,
              church_role: v.church_role,
              role_status: v.role_status,
            };
            const { error: e } = (await sb()?.from('members').update(patch).eq('id', m.id)) ?? {};
            setBusy(false);
            if (e) return setError(errText(e));
            onSaved();
          }}
        >
          Save
        </Btn>
      </div>
    </Modal>
  );
}

/* =================================================================== */
/* Attendance                                                          */
/* =================================================================== */

type Att = { id: string; member_id: string; service_key: string; service_date: string; service_title: string; kind: string; method: string; created_at: string };

export function AttendanceView(_: ViewProps) {
  const [list, setList] = useState<Att[] | null>(null);
  const [people, setPeople] = useState<Record<string, Row>>({});
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    const c = sb();
    if (!c) return;
    const since = new Date(Date.now() - 180 * 86400000).toISOString().slice(0, 10);
    const [a, m] = await Promise.all([
      c.from('attendance').select('*').gte('service_date', since).order('service_date', { ascending: false }).limit(10000),
      c.rpc('admin_members'),
    ]);
    setList((a.data as Att[]) ?? []);
    setPeople(Object.fromEntries(((m.data as Row[]) ?? []).map((r) => [r.id, r])));
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const services = useMemo(() => {
    const g = new Map<string, Att[]>();
    for (const a of list ?? []) g.set(a.service_key, [...(g.get(a.service_key) || []), a]);
    return [...g.values()].sort((x, y) => y[0].service_date.localeCompare(x[0].service_date));
  }, [list]);

  if (!sb()) return <NeedsDb />;

  const pdf = (s: Att[]) => {
    const rows = s
      .map((a) => ({ a, p: people[a.member_id] }))
      .sort((x, y) => (x.p ? name(x.p) : '').localeCompare(y.p ? name(y.p) : ''))
      .map(({ a, p }, i) => [i + 1, p ? name(p) : '—', p?.phone || '', p?.residence || '', a.method === 'usher' ? 'Usher' : 'Self', p?.first_attended === a.service_date ? 'First time' : '']);
    const firsts = rows.filter((r) => r[5]).length;
    return downloadPdf({
      title: `Attendance: ${s[0].service_title}`,
      subtitle: fmtDay(s[0].service_date),
      facts: [
        ['Present', String(s.length)],
        ['First-timers', String(firsts)],
        ['Marked by ushers', String(s.filter((a) => a.method === 'usher').length)],
      ],
      head: ['#', 'Name', 'Contact', 'Residence', 'Recorded', ''],
      rows,
      filename: `attendance-${s[0].service_title}-${s[0].service_date}`,
    });
  };

  return (
    <>
      <ViewHead
        title="Attendance"
        intro="Every service in the last six months. Members record themselves on the site (the register opens 15 minutes before and closes when the gathering ends); ushers fill in the rest."
      />
      {list === null ? (
        <p className="a-muted">Loading…</p>
      ) : !services.length ? (
        <div className="a-card a-pad">
          <p>No attendance yet. Share the link <code>/attend</code> at the start of each gathering, or put it on a QR code on the screen.</p>
        </div>
      ) : (
        <ul className="a-history">
          {services.map((s) => {
            const firsts = s.filter((a) => people[a.member_id]?.first_attended === a.service_date).length;
            const isOpen = open === s[0].service_key;
            return (
              <li key={s[0].service_key} className="a-card a-att">
                <div className="a-att-head">
                  <div>
                    <strong>{s[0].service_title}</strong>
                    <span className="a-muted">{fmtDay(s[0].service_date)}</span>
                  </div>
                  <div className="a-row">
                    <span className="a-pill a-pill-live">{s.length} present</span>
                    {firsts > 0 && <span className="a-pill">{firsts} first-time</span>}
                    <Btn small kind="ghost" onClick={() => setOpen(isOpen ? null : s[0].service_key)}>
                      {isOpen ? 'Hide' : 'Names'}
                    </Btn>
                    <Btn small onClick={() => void pdf(s)}>
                      PDF
                    </Btn>
                  </div>
                </div>
                {isOpen && (
                  <ul className="a-names">
                    {s
                      .map((a) => people[a.member_id])
                      .filter(Boolean)
                      .sort((x, y) => name(x).localeCompare(name(y)))
                      .map((p) => (
                        <li key={p.id}>{name(p)}</li>
                      ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/* =================================================================== */
/* Follow-up (non-leaders)                                             */
/* =================================================================== */

const LEADERS = ['pastor', 'vice-coordinator', 'church-admin', 'admin-leader', 'dept-leader', 'cell-leader'];
const FU = [
  { value: 'to-contact', label: 'To contact' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'settled', label: 'Settled in' },
  { value: 'none', label: 'Not needed' },
];

export function FollowUpView(_: ViewProps) {
  const { rows, error, load, setError } = useMembers();
  const [show, setShow] = useState<'new' | 'missing' | 'all'>('new');
  const [notes, setNotes] = useState<Record<string, string>>({});
  if (!sb()) return <NeedsDb />;

  const now = Date.now();
  const days = (d: string | null) => (d ? Math.floor((now - new Date(`${d}T12:00:00Z`).getTime()) / 86400000) : Infinity);
  const people = (rows ?? []).filter((m) => !LEADERS.includes(m.church_role) && !m.position);
  const list = people
    .filter((m) => {
      if (show === 'new') return m.followup_status === 'to-contact' || (m.followup_status === 'none' && days(m.first_attended) <= 30 && m.times_attended <= 2);
      if (show === 'missing') return m.times_attended >= 2 && days(m.last_attended) >= 21 && days(m.last_attended) < 400;
      return true;
    })
    .sort((a, b) => (b.last_attended || b.created_at).localeCompare(a.last_attended || a.created_at));

  const setStatus = async (m: Row, status: string) => {
    const { error: e } = (await sb()?.from('members').update({ followup_status: status, followup_note: notes[m.id] ?? m.followup_note }).eq('id', m.id)) ?? {};
    if (e) setError(errText(e));
    void load();
  };

  const head = ['Name', 'Contact', 'Residence', 'Year', 'First came', 'Last came', 'Times', 'Status', 'Note'];
  const exp = () => list.map((m) => [name(m), m.phone, m.residence, m.year_level, fmtDay(m.first_attended), fmtDay(m.last_attended), m.times_attended, FU.find((f) => f.value === m.followup_status)?.label || '', m.followup_note]);

  return (
    <>
      <ViewHead title="Follow-up" intro="New people and members we haven’t seen in a while (leaders are not listed). Call or WhatsApp, then mark how it went.">
        <Btn small onClick={() => void downloadPdf({ title: show === 'missing' ? 'Members we miss' : 'Follow-up list', facts: [['People', String(list.length)]], head, rows: exp(), filename: `follow-up-${show}`, landscape: true })}>
          PDF
        </Btn>
      </ViewHead>
      <div className="a-tabs" role="tablist">
        {(
          [
            ['new', 'New people'],
            ['missing', 'Missing (3+ weeks)'],
            ['all', 'Everyone'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={show === id} className={cx('a-tab', show === id && 'is-active')} onClick={() => setShow(id)}>
            {label}
          </button>
        ))}
      </div>
      {error && <p className="a-error">{error}</p>}
      {rows === null ? (
        <p className="a-muted">Loading…</p>
      ) : !list.length ? (
        <p className="a-muted a-pad">No one to follow up here. 🎉</p>
      ) : (
        <ul className="a-people a-fu">
          {list.map((m) => (
            <li key={m.id} className="a-card">
              <div>
                <strong>{name(m)}</strong>
                <span className="a-muted">
                  {[m.residence, m.year_level].filter(Boolean).join(' · ')}
                  {m.residence || m.year_level ? ' · ' : ''}
                  first came {fmtDay(m.first_attended)} · last {fmtDay(m.last_attended)} · {m.times_attended}×
                </span>
                <input
                  className="a-input a-input-sm"
                  placeholder="Note (e.g. called, wants a cell near Tyali)"
                  defaultValue={m.followup_note}
                  maxLength={1000}
                  onChange={(e) => setNotes((n) => ({ ...n, [m.id]: e.target.value }))}
                  onBlur={() => notes[m.id] !== undefined && notes[m.id] !== m.followup_note && void setStatus(m, m.followup_status)}
                />
              </div>
              <div className="a-row">
                <Contact m={m} />
                <select className="a-input a-input-auto" value={m.followup_status} onChange={(e) => void setStatus(m, e.target.value)} aria-label="Follow-up status">
                  {FU.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/* =================================================================== */
/* Analytics                                                           */
/* =================================================================== */

type Stats = {
  today: string;
  members: number;
  accounts: number;
  new30: number;
  active28: number;
  prev28: number;
  followup: number;
  pendingRoles: number;
  weekly: { week: string; visits: number; people: number; firsts: number }[];
  byService: { title: string; services: number; avg: number }[];
  monthlyNew: { month: string; count: number }[];
  prayer: { month: string; count: number }[];
  prayerOpen: number;
  rsvps: { date: string; name: string; said: number; came: number }[];
  missing: { id: string; name: string; phone: string; whatsapp: string; last: string; times: number }[];
  firstTimers: { id: string; name: string; phone: string; first: string }[];
  foundation: Record<string, number>;
  roles: Record<string, number>;
  residences: { name: string; count: number }[];
  years: { name: string; count: number }[];
};

/** One-series bar chart: thin rounded bars on a baseline, hover tooltip, table view. */
function Bars({ data, label, unit = '' }: { data: { k: string; v: number; tip?: string }[]; label: string; unit?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const W = 640;
  const H = 180;
  const pad = { l: 34, r: 8, t: 12, b: 26 };
  const max = Math.max(1, ...data.map((d) => d.v));
  const nice = (() => {
    const p = Math.pow(10, Math.floor(Math.log10(max)));
    return Math.ceil(max / p) * p;
  })();
  const bw = (W - pad.l - pad.r) / Math.max(1, data.length);
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / nice);
  const ticks = [0, nice / 2, nice];
  const every = Math.ceil(data.length / 8);
  return (
    <figure className="a-chart">
      <figcaption>
        <span>{label}</span>
        <button type="button" className="a-link" onClick={() => setTable(!table)}>
          {table ? 'Chart' : 'Table'}
        </button>
      </figcaption>
      {table ? (
        <table className="a-table">
          <tbody>
            {data.map((d) => (
              <tr key={d.k}>
                <th>{d.k}</th>
                <td>
                  {d.v}
                  {unit}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="a-chart-box" onMouseLeave={() => setHover(null)}>
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="a-grid" />
                <text x={pad.l - 6} y={y(t) + 3} className="a-tick" textAnchor="end">
                  {Math.round(t)}
                </text>
              </g>
            ))}
            {data.map((d, i) => {
              const x = pad.l + i * bw;
              const w = Math.max(2, Math.min(28, bw - 2));
              const top = y(d.v);
              const h = H - pad.b - top;
              const r = Math.min(4, w / 2, h);
              return (
                <g key={d.k} onMouseEnter={() => setHover(i)}>
                  <rect x={x} y={pad.t} width={bw} height={H - pad.t - pad.b} fill="transparent" />
                  {h > 0 && (
                    <path
                      className={cx('a-bar', hover === i && 'is-hover')}
                      d={`M${x + (bw - w) / 2},${H - pad.b} v${-(h - r)} q0,${-r} ${r},${-r} h${w - 2 * r} q${r},0 ${r},${r} v${h - r} z`}
                    />
                  )}
                  {i % every === 0 && (
                    <text x={x + bw / 2} y={H - 8} className="a-tick" textAnchor="middle">
                      {d.k}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          {hover !== null && data[hover] && (
            <div className="a-tip" style={{ left: `${((pad.l + (hover + 0.5) * bw) / W) * 100}%` }}>
              <b>
                {data[hover].v}
                {unit}
              </b>
              <span>{data[hover].tip || data[hover].k}</span>
            </div>
          )}
        </div>
      )}
    </figure>
  );
}

function Stat({ label, value, note, warn }: { label: string; value: ReactNode; note?: string; warn?: boolean }) {
  return (
    <div className={cx('a-stat', warn && 'is-warn')}>
      <span className="a-stat-label">{label}</span>
      <strong>{value}</strong>
      {note && <span className="a-muted">{note}</span>}
    </div>
  );
}

const wk = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const mo = (d: string) => new Date(`${d.slice(0, 7)}-15T12:00:00Z`).toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' });

export function AnalyticsView({ go }: ViewProps) {
  const [s, setS] = useState<Stats | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    sb()
      ?.rpc('admin_church_stats')
      .then(({ data, error: e }) => {
        if (e) setError(errText(e));
        else setS(data as Stats);
      });
  }, []);
  if (!sb()) return <NeedsDb />;
  if (error) return <p className="a-error">{error}</p>;
  if (!s) return <p className="a-muted">Crunching the numbers…</p>;

  const change = s.prev28 ? Math.round(((s.active28 - s.prev28) / s.prev28) * 100) : null;
  const weekly = s.weekly ?? [];
  const recent = weekly.slice(-4);
  const earlier = weekly.slice(-8, -4);
  const avg = (l: typeof weekly) => (l.length ? Math.round(l.reduce((a, b) => a + b.people, 0) / l.length) : 0);
  const fsDone = s.foundation?.yes ?? 0;
  const fsTotal = Object.values(s.foundation ?? {}).reduce((a, b) => a + b, 0);
  const showRate = (() => {
    const past = (s.rsvps ?? []).filter((r) => r.date < s.today && r.said > 0);
    const said = past.reduce((a, b) => a + b.said, 0);
    const came = past.reduce((a, b) => a + b.came, 0);
    return said ? Math.round((came / said) * 100) : null;
  })();

  // Plain-language insights.
  const insights: { tone: 'good' | 'warn'; text: string; action?: () => void; label?: string }[] = [];
  if (change !== null) {
    insights.push(
      change >= 0
        ? { tone: 'good', text: `${s.active28} different people came in the last 4 weeks: up ${change}% on the 4 weeks before.` }
        : { tone: 'warn', text: `${s.active28} different people came in the last 4 weeks: down ${Math.abs(change)}% on the 4 weeks before. Worth a word in the next leaders’ meeting.` },
    );
  }
  if (earlier.length && recent.length && avg(recent) < avg(earlier))
    insights.push({ tone: 'warn', text: `Weekly attendance is trending down (about ${avg(recent)} a week lately, from ${avg(earlier)}).` });
  if (s.missing?.length)
    insights.push({ tone: 'warn', text: `${s.missing.length} regulars haven’t been in 3+ weeks.`, action: () => go('followup'), label: 'Open follow-up' });
  if (s.followup) insights.push({ tone: 'warn', text: `${s.followup} new people are still waiting for a first call.`, action: () => go('followup'), label: 'Call them' });
  if (s.pendingRoles) insights.push({ tone: 'warn', text: `${s.pendingRoles} people asked for a church role that nobody has confirmed yet.`, action: () => go('members'), label: 'Confirm roles' });
  if (fsTotal && fsDone / fsTotal < 0.5)
    insights.push({ tone: 'warn', text: `Only ${Math.round((fsDone / fsTotal) * 100)}% of members who answered have finished Foundation School. Consider a new class.` });
  if (showRate !== null)
    insights.push({
      tone: showRate >= 60 ? 'good' : 'warn',
      text: `${showRate}% of people who said “I will be there!” actually marked attendance.${showRate < 60 ? ' Remind them the evening before, and make sure everyone records attendance at the door.' : ''}`,
    });
  if (s.prayerOpen) insights.push({ tone: 'warn', text: `${s.prayerOpen} prayer requests are still open.`, action: () => go('inbox'), label: 'Open inbox' });
  if (s.new30) insights.push({ tone: 'good', text: `${s.new30} new people joined the register in the last 30 days.` });

  const exportPdf = () =>
    downloadPdf({
      title: 'Church report',
      subtitle: `As at ${fmtDay(s.today)}`,
      facts: [
        ['People on record', String(s.members)],
        ['With accounts', String(s.accounts)],
        ['Active (4 weeks)', String(s.active28)],
        ['New (30 days)', String(s.new30)],
        ['Open prayer requests', String(s.prayerOpen)],
      ],
      head: ['Week of', 'Visits', 'Different people', 'First-timers'],
      rows: weekly.map((w) => [wk(w.week), w.visits, w.people, w.firsts]),
      more: [
        { heading: 'Insights', head: ['', 'What the numbers say'], rows: insights.map((i) => [i.tone === 'good' ? '✓' : '!', i.text]) },
        { heading: 'Average attendance by gathering', head: ['Gathering', 'Services', 'Average present'], rows: (s.byService ?? []).map((b) => [b.title, b.services, b.avg]) },
        { heading: 'Members we miss (3+ weeks away)', head: ['Name', 'Contact', 'Last came', 'Times'], rows: (s.missing ?? []).map((m) => [m.name, m.phone, fmtDay(m.last), m.times]) },
        { heading: 'Prayer requests by month', head: ['Month', 'Requests'], rows: (s.prayer ?? []).map((p) => [mo(p.month), p.count]) },
      ],
      filename: `church-report-${s.today}`,
    });

  return (
    <>
      <ViewHead title="Church analytics" intro="Growth, trends and where to focus. Based on the online register, ushers’ register, responses and prayer requests.">
        <Btn small onClick={() => void exportPdf()}>
          Download report (PDF)
        </Btn>
      </ViewHead>

      <div className="a-stats">
        <Stat label="Active, last 4 weeks" value={s.active28} note={change === null ? 'no earlier data' : `${change >= 0 ? '▲' : '▼'} ${Math.abs(change)}% vs previous 4 weeks`} warn={change !== null && change < 0} />
        <Stat label="People on record" value={s.members} note={`${s.accounts} with accounts`} />
        <Stat label="New, last 30 days" value={s.new30} />
        <Stat label="Haven’t been in 3+ weeks" value={s.missing?.length ?? 0} warn={!!s.missing?.length} />
        <Stat label="Open prayer requests" value={s.prayerOpen} warn={!!s.prayerOpen} />
        <Stat label="Turned up after “I will be there”" value={showRate === null ? '—' : `${showRate}%`} />
      </div>

      {insights.length > 0 && (
        <section className="a-card a-pad a-insights">
          <h2 className="a-h2">Insights & areas to improve</h2>
          <ul>
            {insights.map((i, n) => (
              <li key={n} className={`is-${i.tone}`}>
                <span className="a-ins-icon" aria-hidden="true">
                  {i.tone === 'good' ? '✓' : '!'}
                </span>
                <span>{i.text}</span>
                {i.action && (
                  <Btn small kind="ghost" onClick={i.action}>
                    {i.label}
                  </Btn>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="a-chart-grid">
        <Bars label="Different people each week" data={weekly.map((w) => ({ k: wk(w.week), v: w.people, tip: `Week of ${wk(w.week)} · ${w.visits} visits` }))} />
        <Bars label="First-timers each week" data={weekly.map((w) => ({ k: wk(w.week), v: w.firsts, tip: `Week of ${wk(w.week)}` }))} />
        <Bars label="New people each month" data={(s.monthlyNew ?? []).map((m) => ({ k: mo(m.month), v: m.count }))} />
        <Bars label="Prayer requests each month" data={(s.prayer ?? []).map((m) => ({ k: mo(m.month), v: m.count }))} />
        <Bars label="Average attendance by gathering" data={(s.byService ?? []).map((b) => ({ k: b.title.slice(0, 14), v: b.avg, tip: `${b.title} · ${b.services} services` }))} />
        <Bars label="Where people live" data={(s.residences ?? []).slice(0, 10).map((r) => ({ k: r.name.slice(0, 10), v: r.count, tip: r.name }))} />
      </div>

      <div className="a-grid2">
        <section className="a-card a-pad">
          <h2 className="a-h2">Members we miss</h2>
          {!s.missing?.length ? (
            <p className="a-muted">Everyone who comes regularly has been in the last 3 weeks.</p>
          ) : (
            <ul className="a-people">
              {s.missing.slice(0, 15).map((m) => (
                <li key={m.id}>
                  <div>
                    <strong>{m.name}</strong>
                    <span className="a-muted">
                      last came {fmtDay(m.last)} · {m.times}× in total
                    </span>
                  </div>
                  <Contact m={{ phone: m.phone, whatsapp: m.whatsapp, first_name: m.name.split(' ')[0] }} />
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="a-card a-pad">
          <h2 className="a-h2">Who we have</h2>
          <table className="a-table">
            <tbody>
              {Object.entries(s.roles ?? {})
                .sort((a, b) => b[1] - a[1])
                .map(([k, v]) => (
                  <tr key={k}>
                    <th>{roleLabel(k)}</th>
                    <td>{v}</td>
                  </tr>
                ))}
              {(s.years ?? []).map((y) => (
                <tr key={y.name}>
                  <th>{y.name || 'Year not given'}</th>
                  <td>{y.count}</td>
                </tr>
              ))}
              <tr>
                <th>Finished Foundation School</th>
                <td>
                  {fsDone} of {fsTotal}
                </td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>
    </>
  );
}

/* =================================================================== */
/* Departments & leaders                                               */
/* =================================================================== */

type Dept = { key: string; name: string; leader_member_id: string | null; whatsapp_link: string; intro: string };

export function DepartmentsView(_: ViewProps) {
  const { rows, load: loadMembers } = useMembers();
  const [depts, setDepts] = useState<Dept[] | null>(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const loadD = useCallback(async () => {
    const { data, error: e } = (await sb()?.from('departments').select('*').order('name')) ?? {};
    if (e) setError(errText(e));
    setDepts((data as Dept[]) ?? []);
  }, []);
  // Emails admins gave for heads who may not have an account yet (only admins can read these).
  const [headEmails, setHeadEmails] = useState<Record<string, string>>({});
  const loadEmails = useCallback(async () => {
    const { data } = (await sb()?.from('dept_head_emails').select('dept,email')) ?? {};
    setHeadEmails(Object.fromEntries(((data as { dept: string; email: string }[]) ?? []).map((r) => [r.dept, r.email])));
  }, []);
  useEffect(() => {
    void loadD();
    void loadEmails();
  }, [loadD, loadEmails]);
  const flash = useRef(0);
  if (!sb()) return <NeedsDb />;

  const ok = (msg: string) => {
    setSaved(msg);
    window.clearTimeout(flash.current);
    flash.current = window.setTimeout(() => setSaved(''), 3000);
  };
  const people = (rows ?? []).filter((m) => m.has_account);
  const pastor = (rows ?? []).find((m) => m.position === 'pastor');
  const vice = (rows ?? []).find((m) => m.position === 'vice');

  const setPosition = async (id: string | null, pos: 'pastor' | 'vice', current?: Row) => {
    setError('');
    const c = sb();
    if (!c) return;
    if (current && current.id !== id) {
      const r = await c.rpc('admin_set_position', { p_member: current.id, p_position: null });
      if (r.error) return setError(errText(r.error));
    }
    if (id) {
      const r = await c.rpc('admin_set_position', { p_member: id, p_position: pos });
      if (r.error) return setError(errText(r.error));
    }
    ok(pos === 'pastor' ? 'Pastor saved. They are now an admin too.' : 'Vice coordinator saved.');
    void loadMembers();
  };

  const Picker = ({ value, onPick, label }: { value: string; onPick: (id: string | null) => void; label: string }) => (
    <select className="a-input" value={value} onChange={(e) => onPick(e.target.value || null)} aria-label={label}>
      <option value="">— Nobody yet —</option>
      {people.map((m) => (
        <option key={m.id} value={m.id}>
          {name(m)} ({roleLabel(m.church_role)})
        </option>
      ))}
    </select>
  );

  return (
    <>
      <ViewHead
        title="Leaders & departments"
        intro="Only admins choose who leads. Leaders must have an account on the site. The pastor automatically becomes an admin. Each department has one head, and a person can head only one department: heads approve new members, post announcements and events, and manage their team and WhatsApp group from their account page. People who sign up as a head wait for your approval under Responses."
      />
      {error && <p className="a-error">{error}</p>}
      {saved && <p className="a-status-msg">{saved}</p>}
      <section className="a-card a-pad">
        <h2 className="a-h2">Pastor & vice coordinator</h2>
        <div className="a-grid2">
          <label className="a-field">
            <span className="a-label">Pastor / coordinator</span>
            <Picker value={pastor?.id || ''} label="Pastor" onPick={(id) => void setPosition(id, 'pastor', pastor)} />
          </label>
          <label className="a-field">
            <span className="a-label">Vice coordinator</span>
            <Picker value={vice?.id || ''} label="Vice coordinator" onPick={(id) => void setPosition(id, 'vice', vice)} />
          </label>
        </div>
        <p className="a-help">To show their photos on the website, add them under “Leaders on the website”.</p>
      </section>
      {depts === null || rows === null ? (
        <p className="a-muted">Loading…</p>
      ) : (
        <div className="a-grid2">
          {depts.map((d) => {
            const leader = rows.find((m) => m.id === d.leader_member_id);
            const team = rows.filter((m) => m.church_role === DEPTS.find((x) => x.key === d.key)?.role && m.role_status === 'approved');
            return (
              <section key={d.key} className="a-card a-pad">
                <h2 className="a-h2">{d.name}</h2>
                <label className="a-field">
                  <span className="a-label">Department head</span>
                  <Picker
                    value={d.leader_member_id || ''}
                    label={`${d.name} leader`}
                    onPick={async (id) => {
                      const { error: e } = (await sb()?.rpc('admin_set_dept_head', { p_dept: d.key, p_member: id })) ?? {};
                      if (e) return setError(errText(e));
                      ok(id ? `${d.name} head saved. They can now approve members, post and create events.` : `${d.name} has no head now.`);
                      void loadD();
                      void loadMembers();
                    }}
                  />
                </label>
                <label className="a-field">
                  <span className="a-label">…or the head’s email address</span>
                  <input
                    className="a-input"
                    type="email"
                    key={`${d.key}:${headEmails[d.key] || ''}`}
                    defaultValue={headEmails[d.key] || ''}
                    placeholder="leader@example.com"
                    onBlur={async (e) => {
                      const v = e.target.value.trim().toLowerCase();
                      if (v === (headEmails[d.key] || '')) return;
                      const { data, error: er } = (await sb()?.rpc('admin_set_dept_head_email', { p_dept: d.key, p_email: v })) ?? {};
                      if (er) return setError(errText(er));
                      ok(
                        data === 'assigned'
                          ? `${v} already has an account, so they are now head of the ${d.name}.`
                          : data === 'waiting'
                            ? `Saved. When ${v} creates an account, they become head of the ${d.name} automatically.`
                            : `Email removed for the ${d.name}.`,
                      );
                      void loadEmails();
                      void loadD();
                      void loadMembers();
                    }}
                  />
                  <span className="a-help">
                    When someone signs up with this email, they get full head access straight away, without waiting for approval.
                  </span>
                </label>
                {leader && <Contact m={leader} />}
                {leader && (
                  <div className="a-field">
                    <span className="a-label">Head’s photo (shown on Ministries, About and to members)</span>
                    <ImageControl
                      shape="circle"
                      src={leader.photo || ''}
                      onChange={async (src) => {
                        const { error: e } = (await sb()?.from('members').update({ photo: src }).eq('id', leader.id)) ?? {};
                        if (e) return setError(errText(e));
                        ok('Photo saved.');
                        void loadMembers();
                      }}
                    />
                  </div>
                )}
                <label className="a-field">
                  <span className="a-label">WhatsApp group link</span>
                  <input
                    className="a-input"
                    defaultValue={d.whatsapp_link}
                    placeholder="https://chat.whatsapp.com/…"
                    onBlur={async (e) => {
                      if (e.target.value === d.whatsapp_link) return;
                      const { error: er } = (await sb()?.from('departments').update({ whatsapp_link: e.target.value.trim() }).eq('key', d.key)) ?? {};
                      if (er) return setError(errText(er));
                      ok('Link saved.');
                      void loadD();
                    }}
                  />
                </label>
                <p className="a-muted">
                  {team.length} {team.length === 1 ? 'member' : 'members'} in the team
                </p>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
