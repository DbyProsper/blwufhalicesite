'use client';

// The "My department" tab: join a team, your team's resources and WhatsApp group,
// leader tools (join requests, team list, group link), the prayer manager's requests
// and the ushers' attendance register.

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { EventItem, Gathering, Resource } from '@/lib/types';
import {
  DEPTS,
  deptName,
  errText,
  fullName,
  roleLabel,
  sb,
  telLink,
  type DeptKey,
  type Department,
  type Member,
} from '@/lib/members';
import { DAYS } from '@/lib/schedule';
import { cx, slugify, todayIn, whatsappLink, youtubeEmbed, youtubeSearchQuery } from '@/lib/util';
import { Icon } from './icons';
import { useMember } from './Member';
import { SiteModal } from './Church';
import { DeptBoard, HeadChip, useDeptHeads } from './DeptPosts';

export function DepartmentArea({
  resources,
  gatherings,
  events,
  consentText,
  onProfile,
}: {
  resources: Resource[];
  gatherings: Gathering[];
  events: EventItem[];
  consentText?: string;
  /** Opens the Profile tab (where a leader says which department they head). */
  onProfile?: () => void;
}) {
  const { member, myDept, ledDept, pendingDept, refresh } = useMember();
  const [leaving, setLeaving] = useState(false);
  const [leaveError, setLeaveError] = useState('');
  const heads = useDeptHeads();
  const [depts, setDepts] = useState<Department[]>([]);
  const load = useCallback(async () => {
    const { data } = (await sb()?.from('departments').select('*')) ?? {};
    setDepts((data as Department[]) ?? []);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  if (!member) return null;
  const dept = ledDept || myDept;
  // Only ushers (and their head) take attendance here; admins do it from the admin area.
  const isUsher = ledDept === 'ushers' || (member.church_role === 'usher' && member.role_status === 'approved');
  // A department leader whose department isn't linked yet: they choose it in their profile.
  const unlinkedLeader = !ledDept && member.church_role === 'dept-leader' && member.role_status === 'approved';
  const d = depts.find((x) => x.key === dept);
  const audience = (r: Resource) =>
    !r.hidden &&
    (r.audience === 'members' ||
      r.audience === 'everyone' ||
      r.audience === dept ||
      (r.audience === 'leaders' && (!!ledDept || ['pastor', 'vice-coordinator', 'church-admin', 'admin-leader', 'dept-leader', 'cell-leader'].includes(member.church_role))));
  const mine = resources.filter(audience);
  // Waiting for approval: they see what the department offers, but it stays locked.
  const waiting = !dept && pendingDept ? pendingDept : null;
  const waitingHead = member.church_role === 'dept-leader' && member.role_status === 'pending';
  const locked = waiting ? resources.filter((r) => !r.hidden && r.audience === waiting && !mine.includes(r)) : [];
  const head = heads.find((h) => h.dept === (dept || waiting));

  return (
    <div className="acct-grid">
      {unlinkedLeader && (
        <section className="acct-card acct-wide acct-waiting">
          <p className="eyebrow">One more step</p>
          <h2 className="h3">Which department do you head?</h2>
          <p>
            You’re a department leader, but no department is linked to you yet. Choose it in your profile. After that you can
            approve new members, post announcements and create events for your department here.
          </p>
          {onProfile && (
            <button type="button" className="btn btn-gold btn-sm" onClick={onProfile}>
              <span>Choose my department</span>
            </button>
          )}
        </section>
      )}
      {waiting && (
        <section className="acct-card acct-wide acct-waiting">
          <p className="eyebrow">Waiting for approval</p>
          <h2 className="h3">{waitingHead ? `Head of the ${deptName(waiting)}` : deptName(waiting)}</h2>
          <p>
            {waitingHead
              ? 'An admin confirms department heads. Once you are approved you can see the department’s resources, post announcements and create events.'
              : `The head of the ${deptName(waiting)} approves new members. Until then the department’s resources stay locked.`}
          </p>
          {!waitingHead && head && <HeadChip head={head} text={`Hi ${head.first_name}! I asked to join the ${head.dept_name} on the website.`} />}
        </section>
      )}
      {dept && (
        <section className="acct-card acct-wide">
          <p className="eyebrow">{ledDept ? 'You are the head of' : 'Your department'}</p>
          <h2 className="h3">{deptName(dept)}</h2>
          {!ledDept && head && <HeadChip head={head} text={`Hi ${head.first_name}!`} />}
          {d?.intro && <p>{d.intro}</p>}
          {d?.whatsapp_link ? (
            <a className="btn btn-soft btn-sm" href={d.whatsapp_link} target="_blank" rel="noopener noreferrer">
              <Icon name="whatsapp" size={17} />
              <span>Open the {deptName(dept)} WhatsApp group</span>
            </a>
          ) : (
            <p className="small muted">{ledDept ? 'Add your WhatsApp group link below so your team can join.' : 'Your leader will share the WhatsApp group link here.'}</p>
          )}
        </section>
      )}

      {dept && <DeptBoard dept={dept} canPost={ledDept === dept} consentText={consentText} />}
      {ledDept && d && <LeaderTools dept={d} onSaved={load} />}
      {ledDept === 'prayer' && <PrayerRequests />}
      {isUsher && <UsherRegister gatherings={gatherings} events={events} />}

      {mine.length > 0 && (
        <section className="acct-card acct-wide">
          <h2 className="h3">Resources</h2>
          <ResourceList items={mine} />
        </section>
      )}
      {locked.length > 0 && (
        <section className="acct-card acct-wide">
          <h2 className="h3">
            {deptName(waiting || '')} resources <span className="tag tag-warn">locked</span>
          </h2>
          <p className="small muted">These open once {waitingHead ? 'an admin approves you' : 'the head approves you'}.</p>
          <ResourceList items={locked} locked />
        </section>
      )}

      {ledDept ? (
        <section className="acct-card acct-wide">
          <h2 className="h3">Other departments</h2>
          <p className="muted small">
            You are the head of the {deptName(ledDept)}, so you can’t join another department. An admin can change who heads a department.
          </p>
        </section>
      ) : unlinkedLeader || waiting ? null : myDept ? (
        <section className="acct-card acct-wide">
          <h2 className="h3">Other departments</h2>
          <p className="muted small">
            You serve in the {deptName(myDept)}. To join another department, leave this one first and then ask to join the other.
          </p>
          {leaveError && <p className="form-error">{leaveError}</p>}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={leaving}
            onClick={async () => {
              if (!window.confirm(`Leave the ${deptName(myDept)}? You will need the head’s approval to join again.`)) return;
              setLeaving(true);
              setLeaveError('');
              const { error: err } = (await sb()?.rpc('leave_department')) ?? {};
              setLeaving(false);
              if (err) return setLeaveError(errText(err));
              await refresh();
            }}
          >
            <span>{leaving ? 'Leaving…' : `Leave the ${deptName(myDept)}`}</span>
          </button>
        </section>
      ) : (
        <JoinDepartments current={null} pending={member.role_status === 'pending' ? member.church_role : ''} />
      )}
    </div>
  );
}

/* ---------- resources ---------- */

export function ResourceList({ items, locked }: { items: Resource[]; locked?: boolean }) {
  const [play, setPlay] = useState<Resource | null>(null);
  const groups = useMemo(() => {
    const m = new Map<string, Resource[]>();
    items.forEach((r) => m.set(r.category || 'Other', [...(m.get(r.category || 'Other') || []), r]));
    return [...m.entries()];
  }, [items]);
  return (
    <div className="res">
      {groups.map(([cat, list]) => (
        <div key={cat} className="res-group">
          <h3 className="res-cat">{cat}</h3>
          <ul className="res-list">
            {list.map((r) => {
              const yt = youtubeEmbed(r.url);
              const ytId = yt.split('/').pop();
              const video = !yt && (/\.(mp4|webm|mov)(\?|$)/i.test(r.url) || !!youtubeSearchQuery(r.url));
              return (
                <li key={r.id} className="res-item">
                  {locked ? (
                    <span className="res-icon">
                      <Icon name="lock" size={18} />
                    </span>
                  ) : yt ? (
                    <button type="button" className="res-thumb" onClick={() => setPlay(r)} aria-label={`Play ${r.title}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`https://i.ytimg.com/vi/${ytId}/mqdefault.jpg`} alt="" loading="lazy" />
                      <span className="video-play">
                        <Icon name="play" size={16} />
                      </span>
                    </button>
                  ) : (
                    <span className="res-icon">
                      <Icon name={video ? 'play' : /youtube\.com/.test(r.url) ? 'youtube' : 'external'} size={20} />
                    </span>
                  )}
                  <div>
                    <b>{r.title}</b>
                    {r.description && <small className="muted">{r.description}</small>}
                  </div>
                  {locked ? (
                    <span className="tag">Locked</span>
                  ) : yt || video ? (
                    <button type="button" className="chip-link" onClick={() => setPlay(r)}>
                      Watch
                    </button>
                  ) : r.url ? (
                    <button type="button" className="chip-link" onClick={() => setPlay(r)}>
                      Open
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {play && (
        <SiteModal title={play.title} onClose={() => setPlay(null)}>
          {youtubeSearchQuery(play.url) ? (
            <TutorialPlayer query={youtubeSearchQuery(play.url)} />
          ) : youtubeEmbed(play.url) ? (
            <div className="video-modal">
              <iframe src={`${youtubeEmbed(play.url)}?autoplay=1&playsinline=1&rel=0`} title={play.title} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
            </div>
          ) : /\.(mp4|webm|mov)(\?|$)/i.test(play.url) ? (
            <div className="video-modal">
              <video src={play.url} controls autoPlay playsInline />
            </div>
          ) : (
            // Documents and pages open here, inside the site.
            <div className="doc-modal">
              <iframe src={play.url} title={play.title} />
            </div>
          )}
        </SiteModal>
      )}
    </div>
  );
}

/** A tutorial that is a YouTube search: the matching videos, played here. */
function TutorialPlayer({ query }: { query: string }) {
  const [videos, setVideos] = useState<{ id: string; title: string }[] | null>(null);
  const [error, setError] = useState('');
  const [current, setCurrent] = useState('');
  useEffect(() => {
    let live = true;
    fetch(`/api/youtube/search?q=${encodeURIComponent(query)}`)
      .then(async (res) => {
        const out = (await res.json()) as { videos?: { id: string; title: string }[]; error?: string };
        if (!res.ok) throw new Error(out.error || 'Could not load the videos.');
        return out.videos || [];
      })
      .then((list) => {
        if (!live) return;
        setVideos(list);
        setCurrent(list[0]?.id || '');
      })
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : 'Could not load the videos.'));
    return () => {
      live = false;
    };
  }, [query]);

  if (error) return <p className="form-error">{error}</p>;
  if (!videos) return <p className="muted">Finding the videos…</p>;
  if (!videos.length) return <p className="muted">No videos found for this tutorial right now. Please try again later.</p>;
  return (
    <div className="tut">
      <div className="video-modal">
        <iframe
          key={current}
          src={`https://www.youtube-nocookie.com/embed/${current}?autoplay=1&playsinline=1&rel=0`}
          title={videos.find((v) => v.id === current)?.title || 'Tutorial'}
          allow="autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
        />
      </div>
      <ul className="tut-list">
        {videos.map((v) => (
          <li key={v.id}>
            <button type="button" className={cx('tut-item', v.id === current && 'is-on')} onClick={() => setCurrent(v.id)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`} alt="" loading="lazy" />
              <span>{v.title}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- joining ---------- */

function JoinDepartments({ current, pending }: { current: DeptKey | null; pending: string }) {
  const { member } = useMember();
  const [mine, setMine] = useState<{ dept: string; status: string }[]>([]);
  const [ask, setAsk] = useState<DeptKey | null>(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const heads = useDeptHeads();

  const load = useCallback(async () => {
    if (!member) return;
    const { data } = (await sb()?.from('join_requests').select('dept, status').eq('member_id', member.id)) ?? {};
    setMine((data as { dept: string; status: string }[]) ?? []);
  }, [member]);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section className="acct-card acct-wide">
      <h2 className="h3">{current ? 'Other departments' : 'Serve in a department'}</h2>
      <p className="muted small">
        Ask to join one department here. The head approves new members. You can serve in one department at a time.
      </p>
      {pending && <p className="form-ok">You asked to serve as {roleLabel(pending)}. A leader will confirm it soon.</p>}
      {error && !ask && <p className="form-error">{error}</p>}
      <div className="dept-grid">
        {DEPTS.filter((d) => d.key !== current).map((d) => {
          const req = mine.find((r) => r.dept === d.key && r.status === 'new');
          const other = !req && mine.some((r) => r.status === 'new' && DEPTS.some((x) => x.key === r.dept));
          return (
            <div key={d.key} className="dept-card">
              <b>{d.name}</b>
              {heads.find((h) => h.dept === d.key) && <HeadChip head={heads.find((h) => h.dept === d.key)!} />}
              {req ? (
                <span className="dept-req">
                  <span className="tag">Request sent</span>
                  <button
                    type="button"
                    className="chip-link"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      setError('');
                      const { error: err } = (await sb()?.rpc('cancel_join_request', { p_dept: d.key })) ?? {};
                      setBusy(false);
                      if (err) return setError(errText(err));
                      void load();
                    }}
                  >
                    Cancel request
                  </button>
                </span>
              ) : other ? (
                <span className="tag" title="Cancel your other request first">One at a time</span>
              ) : (
                <button
                  type="button"
                  className="chip-link"
                  onClick={() => {
                    setAsk(d.key);
                    setMsg('');
                    setError('');
                  }}
                >
                  Ask to join
                </button>
              )}
            </div>
          );
        })}
      </div>
      {ask && (
        <SiteModal title={`Join the ${deptName(ask)}`} onClose={() => setAsk(null)}>
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError('');
              const { error: err } = (await sb()?.rpc('request_join', { p_dept: ask, p_message: msg })) ?? {};
              setBusy(false);
              if (err) return setError(errText(err));
              setAsk(null);
              void load();
            }}
          >
            <p className="muted">The head sees your name and number, approves you and gets in touch.</p>
            <label className="field field-wide">
              <span className="field-label">A note for the head (optional)</span>
              <textarea rows={3} maxLength={600} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="e.g. I play keys / I have a DSLR / I love to pray" />
            </label>
            {error && <p className="form-error">{error}</p>}
            <button className="btn btn-gold" disabled={busy}>
              <span>{busy ? 'Sending…' : 'Send request'}</span>
            </button>
          </form>
        </SiteModal>
      )}
    </section>
  );
}

/* ---------- leader tools ---------- */

type Req = { id: string; member_id: string; dept: string; role: string; message: string; status: string; read: boolean; created_at: string };

function ContactButtons({ m }: { m: Pick<Member, 'phone' | 'whatsapp' | 'first_name'> }) {
  const tel = telLink(m.phone);
  const wa = whatsappLink(m.whatsapp || m.phone, `Hi ${m.first_name}!`);
  return (
    <span className="contact-btns">
      {tel && (
        <a className="chip-link" href={tel}>
          <Icon name="phone" size={14} /> Call
        </a>
      )}
      {wa && (
        <a className="chip-link" href={wa} target="_blank" rel="noopener noreferrer">
          <Icon name="whatsapp" size={14} /> WhatsApp
        </a>
      )}
    </span>
  );
}

function LeaderTools({ dept, onSaved }: { dept: Department; onSaved: () => void }) {
  const [reqs, setReqs] = useState<Req[]>([]);
  const [people, setPeople] = useState<Record<string, Member>>({});
  const [team, setTeam] = useState<Member[]>([]);
  const [link, setLink] = useState(dept.whatsapp_link);
  const [intro, setIntro] = useState(dept.intro);
  const [saved, setSaved] = useState('');
  const [error, setError] = useState('');
  const role = DEPTS.find((d) => d.key === dept.key)?.role;

  const load = useCallback(async () => {
    const c = sb();
    if (!c) return;
    const [r, t] = await Promise.all([
      c.from('join_requests').select('*').eq('dept', dept.key).order('created_at', { ascending: false }).limit(200),
      c.from('members').select('*').eq('church_role', role).eq('role_status', 'approved').order('first_name'),
    ]);
    const list = (r.data as Req[]) ?? [];
    setReqs(list);
    setTeam((t.data as Member[]) ?? []);
    const ids = [...new Set(list.map((x) => x.member_id))];
    if (ids.length) {
      const { data } = await c.from('members').select('*').in('id', ids);
      setPeople(Object.fromEntries(((data as Member[]) ?? []).map((m) => [m.id, m])));
    }
    const unread = list.filter((x) => !x.read).map((x) => x.id);
    if (unread.length) await c.from('join_requests').update({ read: true }).in('id', unread);
  }, [dept.key, role]);

  useEffect(() => {
    void load();
  }, [load]);

  const open = reqs.filter((r) => r.status === 'new');
  return (
    <>
      <section className="acct-card acct-wide">
        <h2 className="h3">
          Join requests {open.length > 0 && <span className="count-badge">{open.length}</span>}
        </h2>
        {!reqs.length ? (
          <p className="muted">No one has asked to join yet.</p>
        ) : (
          <ul className="people-list">
            {reqs.map((r) => {
              const p = people[r.member_id];
              return (
                <li key={r.id} className={cx('person', r.status !== 'new' && 'is-done')}>
                  <div>
                    <b>{p ? fullName(p) : 'Someone'}</b>
                    <small className="muted">
                      {new Date(r.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                      {p?.residence ? ` · ${p.residence}` : ''}
                      {p?.year_level ? ` · ${p.year_level}` : ''}
                      {r.status !== 'new' ? ` · ${r.status}` : ''}
                    </small>
                    {r.message && <p className="small">“{r.message}”</p>}
                  </div>
                  <div className="person-actions">
                    {p && <ContactButtons m={p} />}
                    {r.status === 'new' && (
                      <>
                        <button
                          type="button"
                          className="btn btn-gold btn-sm"
                          onClick={async () => {
                            const { error: err } = (await sb()?.rpc('handle_join_request', { p_id: r.id, p_accept: true })) ?? {};
                            if (err) setError(errText(err));
                            void load();
                          }}
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          className="btn btn-text btn-sm"
                          onClick={async () => {
                            const { error: err } = (await sb()?.rpc('handle_join_request', { p_id: r.id, p_accept: false })) ?? {};
                            if (err) setError(errText(err));
                            void load();
                          }}
                        >
                          Decline
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {error && <p className="form-error">{error}</p>}
      </section>

      <section className="acct-card">
        <h2 className="h3">Your team ({team.length})</h2>
        {!team.length ? (
          <p className="muted">Accepted members show here.</p>
        ) : (
          <ul className="people-list compact">
            {team.map((p) => (
              <li key={p.id} className="person">
                <div>
                  <b>{fullName(p)}</b>
                  <small className="muted">{[p.residence, p.year_level].filter(Boolean).join(' · ')}</small>
                </div>
                <ContactButtons m={p} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="acct-card">
        <h2 className="h3">Department page</h2>
        <form
          className="form"
          onSubmit={async (e) => {
            e.preventDefault();
            setSaved('');
            if (link && !/^https:\/\/(chat\.whatsapp\.com|wa\.me|whatsapp\.com)\//.test(link)) {
              return setError('Paste a WhatsApp group invite link (https://chat.whatsapp.com/…).');
            }
            const { error: err } = (await sb()?.from('departments').update({ whatsapp_link: link.trim(), intro: intro.trim() }).eq('key', dept.key)) ?? {};
            if (err) return setError(errText(err));
            setError('');
            setSaved('Saved.');
            onSaved();
          }}
        >
          <label className="field field-wide">
            <span className="field-label">WhatsApp group link</span>
            <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://chat.whatsapp.com/…" maxLength={300} />
          </label>
          <label className="field field-wide">
            <span className="field-label">Note for your team</span>
            <textarea rows={3} value={intro} onChange={(e) => setIntro(e.target.value)} maxLength={1000} />
          </label>
          <button className="btn btn-gold btn-sm">
            <span>Save</span>
          </button>
          {saved && <span className="form-ok">{saved}</span>}
        </form>
      </section>
    </>
  );
}

/* ---------- prayer manager ---------- */

type Prayer = { id: string; created_at: string; data: Record<string, string | boolean>; handled: boolean };

function PrayerRequests() {
  const [list, setList] = useState<Prayer[] | null>(null);
  const [showDone, setShowDone] = useState(false);
  const load = useCallback(async () => {
    const { data } = (await sb()?.from('submissions').select('id, created_at, data, handled').eq('kind', 'prayer').order('created_at', { ascending: false }).limit(300)) ?? {};
    setList((data as Prayer[]) ?? []);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const shown = (list ?? []).filter((p) => showDone || !p.handled);
  return (
    <section className="acct-card acct-wide">
      <h2 className="h3">
        Prayer requests {list && <span className="count-badge">{list.filter((p) => !p.handled).length}</span>}
      </h2>
      <label className="check-inline small">
        <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />
        <span>Show prayed-for requests too</span>
      </label>
      {list === null ? (
        <p className="muted">Loading…</p>
      ) : !shown.length ? (
        <p className="muted">No open prayer requests.</p>
      ) : (
        <ul className="people-list">
          {shown.map((p) => {
            const contact = String(p.data.contact || '');
            const wa = /\d{6,}/.test(contact) ? whatsappLink(contact) : '';
            return (
              <li key={p.id} className={cx('person', p.handled && 'is-done')}>
                <div>
                  <b>{String(p.data.name || 'Anonymous')}</b>
                  <small className="muted">{new Date(p.created_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small>
                  <p>{String(p.data.request || '')}</p>
                </div>
                <div className="person-actions">
                  {wa && (
                    <a className="chip-link" href={wa} target="_blank" rel="noopener noreferrer">
                      <Icon name="whatsapp" size={14} /> WhatsApp
                    </a>
                  )}
                  {contact && !wa && <span className="small muted">{contact}</span>}
                  <button
                    type="button"
                    className={cx('btn btn-sm', p.handled ? 'btn-text' : 'btn-soft')}
                    onClick={async () => {
                      await sb()?.from('submissions').update({ handled: !p.handled }).eq('id', p.id);
                      void load();
                    }}
                  >
                    {p.handled ? 'Mark open' : 'Prayed for ✓'}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="small muted">Requests marked “pastor only” are not shown here.</p>
    </section>
  );
}

/* ---------- ushers: manual register ---------- */

type Person = { id: string; first_name: string; surname: string };

export function UsherRegister({ gatherings, events }: { gatherings: Gathering[]; events: EventItem[] }) {
  const today = todayIn('Africa/Johannesburg');
  const todays = gatherings.find((g) => g.day === new Date(`${today}T12:00:00Z`).getUTCDay());
  const [kind, setKind] = useState<'g' | 'e' | 'x'>('g');
  const [gid, setGid] = useState(todays?.id || gatherings[0]?.id || '');
  const [eid, setEid] = useState(events[0]?.id || '');
  const [other, setOther] = useState('');
  const [date, setDate] = useState(today);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [marked, setMarked] = useState<Set<string>>(new Set());
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [busyId, setBusyId] = useState('');

  const minDate = useMemo(() => {
    const d = new Date(`${today}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 60);
    return d.toISOString().slice(0, 10);
  }, [today]);

  const service = useMemo(() => {
    if (kind === 'g') {
      const g = gatherings.find((x) => x.id === gid);
      return g ? { key: `g:${g.id}:${date}`, title: g.name, kind: 'gathering' } : null;
    }
    if (kind === 'e') {
      const e = events.find((x) => x.id === eid);
      return e ? { key: `e:${e.id}:${date}`, title: e.title, kind: 'event' } : null;
    }
    const s = slugify(other).slice(0, 60);
    return s ? { key: `x:${s}:${date}`, title: other.trim(), kind: 'other' } : null;
  }, [kind, gid, eid, other, date, gatherings, events]);

  const loadPeople = useCallback(async () => {
    const { data, error: err } = (await sb()?.rpc('usher_people')) ?? {};
    if (err) setError(errText(err));
    setPeople((data as Person[]) ?? []);
  }, []);
  useEffect(() => {
    void loadPeople();
  }, [loadPeople]);

  useEffect(() => {
    if (!service) return setMarked(new Set());
    sb()
      ?.rpc('usher_marked', { p_key: service.key })
      .then(({ data }: { data: unknown }) => setMarked(new Set((data as string[]) ?? [])));
  }, [service]);

  async function toggle(p: Person) {
    if (!service) return setError('Choose the service first.');
    const present = !marked.has(p.id);
    setBusyId(p.id);
    setMarked((cur) => {
      const n = new Set(cur);
      if (present) n.add(p.id);
      else n.delete(p.id);
      return n;
    });
    const { error: err } =
      (await sb()?.rpc('usher_mark', { p: { member_id: p.id, key: service.key, date, title: service.title, kind: service.kind, present } })) ?? {};
    setBusyId('');
    if (err) {
      setError(errText(err));
      setMarked((cur) => {
        const n = new Set(cur);
        if (present) n.delete(p.id);
        else n.add(p.id);
        return n;
      });
    }
  }

  const shown = (people ?? []).filter((p) => !q || `${p.first_name} ${p.surname}`.toLowerCase().includes(q.toLowerCase()));
  const letters = [...new Set(shown.map((p) => p.first_name.slice(0, 1).toUpperCase()))];

  return (
    <section className="acct-card acct-wide usher">
      <h2 className="h3">Attendance register (ushers)</h2>
      <p className="muted small">For services that weren’t recorded online. Tap a name to mark them present; tap again to undo.</p>
      <div className="usher-pick">
        <div className="seg">
          <button type="button" className={cx(kind === 'g' && 'is-active')} onClick={() => setKind('g')}>
            Gathering
          </button>
          <button type="button" className={cx(kind === 'e' && 'is-active')} onClick={() => setKind('e')} disabled={!events.length}>
            Event
          </button>
          <button type="button" className={cx(kind === 'x' && 'is-active')} onClick={() => setKind('x')}>
            Other
          </button>
        </div>
        {kind === 'g' && (
          <select value={gid} onChange={(e) => setGid(e.target.value)} aria-label="Gathering">
            {gatherings.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} ({DAYS[g.day]})
              </option>
            ))}
          </select>
        )}
        {kind === 'e' && (
          <select value={eid} onChange={(e) => setEid(e.target.value)} aria-label="Event">
            {events.map((e) => (
              <option key={e.id} value={e.id}>
                {e.title}
              </option>
            ))}
          </select>
        )}
        {kind === 'x' && <input value={other} onChange={(e) => setOther(e.target.value)} placeholder="e.g. Special prayer meeting" maxLength={100} aria-label="Service name" />}
        <input type="date" value={date} min={minDate} max={today} onChange={(e) => setDate(e.target.value)} aria-label="Date" />
      </div>
      <div className="usher-bar">
        <label className="search">
          <Icon name="search" size={17} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a name…" aria-label="Find a name" />
        </label>
        <span className="usher-count">
          <b>{marked.size}</b> present
        </span>
        <button type="button" className="btn btn-soft btn-sm" onClick={() => setAdding(true)}>
          + Add someone new
        </button>
      </div>
      {error && <p className="form-error">{error}</p>}
      {people === null ? (
        <p className="muted">Loading names…</p>
      ) : (
        <div className="usher-list-wrap">
          <nav className="usher-index" aria-label="Jump to letter">
            {letters.map((l) => (
              <a key={l} href={`#usher-${l}`}>
                {l}
              </a>
            ))}
          </nav>
          <ul className="usher-list">
            {shown.map((p, i) => {
              const L = p.first_name.slice(0, 1).toUpperCase();
              const firstOf = i === 0 || shown[i - 1].first_name.slice(0, 1).toUpperCase() !== L;
              const on = marked.has(p.id);
              return (
                <li key={p.id} id={firstOf ? `usher-${L}` : undefined}>
                  {firstOf && <span className="usher-letter">{L}</span>}
                  <button type="button" className={cx('usher-name', on && 'is-on')} onClick={() => toggle(p)} disabled={busyId === p.id} aria-pressed={on}>
                    <span className="usher-check">{on && <Icon name="check" size={15} />}</span>
                    {p.first_name} {p.surname}
                  </button>
                </li>
              );
            })}
            {!shown.length && <li className="muted">No one matches “{q}”. Add them as someone new.</li>}
          </ul>
        </div>
      )}
      {adding && (
        <SiteModal title="Add someone new" onClose={() => setAdding(false)}>
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              const p = {
                first_name: String(fd.get('first_name') || ''),
                surname: String(fd.get('surname') || ''),
                phone: String(fd.get('phone') || ''),
                residence: String(fd.get('residence') || ''),
                consent: fd.get('consent') === 'on',
              };
              const { data, error: err } = (await sb()?.rpc('usher_add_person', { p })) ?? {};
              if (err) return setError(errText(err));
              setAdding(false);
              await loadPeople();
              if (data && service) await toggle({ id: data as string, first_name: p.first_name, surname: p.surname });
            }}
          >
            <div className="form-grid">
              <label className="field">
                <span className="field-label">Name</span>
                <input name="first_name" required maxLength={60} />
              </label>
              <label className="field">
                <span className="field-label">Surname</span>
                <input name="surname" maxLength={60} />
              </label>
              <label className="field">
                <span className="field-label">Contact number (optional)</span>
                <input name="phone" maxLength={20} inputMode="tel" />
              </label>
              <label className="field">
                <span className="field-label">Residence (optional)</span>
                <input name="residence" maxLength={80} />
              </label>
            </div>
            <label className="consent">
              <input type="checkbox" name="consent" />
              <span>They agreed that the church may keep their contact details (needed if you add a number).</span>
            </label>
            <button className="btn btn-gold">
              <span>Add and mark present</span>
            </button>
          </form>
        </SiteModal>
      )}
    </section>
  );
}
