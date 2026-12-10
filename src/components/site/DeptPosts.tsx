'use client';

// Department heads post announcements and events (with registration) for their team,
// or for everyone on the website. Members of the team see them on their department tab;
// posts for everyone also show on the Events page and on every member's overview.

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { EventItem } from '@/lib/types';
import { deptName, errText, fullName, loadDeptHeads, sb, type DeptHead, type DeptKey, type DeptPost } from '@/lib/members';
import { cx, focusStyle, formatDate, todayIn, whatsappLink } from '@/lib/util';
import { Icon } from './icons';
import { EventRegister, SiteModal } from './Church';
import { useMember } from './Member';

const TZ = 'Africa/Johannesburg';

/** A department event in the shape the event register button understands. */
function asEvent(p: DeptPost): EventItem {
  return {
    id: `d:${p.id}`,
    title: p.title,
    date: p.event_date || '',
    endDate: '',
    time: p.event_time,
    venue: p.venue,
    description: p.body,
    image: { src: '', alt: '' },
    link: '',
    linkLabel: '',
    featured: false,
    hidden: false,
    registration: { enabled: p.registration, capacity: p.capacity, closes: '', question: p.question, attendance: false },
  };
}

function PostCard({ p, canManage, onChanged, consentText }: { p: DeptPost; canManage: boolean; onChanged: () => void; consentText?: string }) {
  const [regs, setRegs] = useState<{ first_name: string; surname: string; phone: string; whatsapp: string; residence: string; answer: string; created_at: string }[] | null>(null);
  const [error, setError] = useState('');
  const today = todayIn(TZ);
  const past = p.kind === 'event' && !!p.event_date && p.event_date < today;

  async function showRegs() {
    setError('');
    const { data, error: err } = (await sb()?.rpc('dept_post_registrations', { p_post: p.id })) ?? {};
    if (err) return setError(errText(err));
    setRegs((data as typeof regs) ?? []);
  }

  return (
    <article className={cx('post', `post-${p.kind}`, past && 'is-past')}>
      <div className="post-head">
        <span className={cx('tag', p.kind === 'event' && 'tag-gold')}>{p.kind === 'event' ? 'Event' : 'Announcement'}</span>
        <span className="small muted">
          {deptName(p.dept)}
          {p.audience === 'everyone' ? ' · for everyone' : ''}
        </span>
      </div>
      <h3 className="post-title">{p.title}</h3>
      {p.kind === 'event' && (p.event_date || p.event_time || p.venue) && (
        <p className="post-when small">
          <Icon name="calendar" size={14} /> {[p.event_date && formatDate(p.event_date), p.event_time, p.venue].filter(Boolean).join(' · ')}
        </p>
      )}
      {p.body && <p className="post-body">{p.body}</p>}
      <div className="post-actions">
        {p.kind === 'event' && p.registration && !past && <EventRegister e={asEvent(p)} today={today} consentText={consentText} />}
        {canManage && p.kind === 'event' && p.registration && (
          <button type="button" className="chip-link" onClick={() => void showRegs()}>
            <Icon name="users" size={14} /> Registrations
          </button>
        )}
        {canManage && (
          <button
            type="button"
            className="chip-link chip-danger"
            onClick={async () => {
              if (!window.confirm(`Delete “${p.title}”?`)) return;
              const { error: err } = (await sb()?.from('dept_posts').delete().eq('id', p.id)) ?? {};
              if (err) return setError(errText(err));
              onChanged();
            }}
          >
            Delete
          </button>
        )}
      </div>
      {error && <p className="form-error">{error}</p>}
      {regs && (
        <SiteModal title={`Registered for ${p.title}`} onClose={() => setRegs(null)}>
          {!regs.length ? (
            <p className="muted">Nobody has registered yet.</p>
          ) : (
            <>
              <p className="muted">{regs.length} registered</p>
              <ul className="people-list compact">
                {regs.map((r, i) => {
                  const wa = whatsappLink(r.whatsapp || r.phone, `Hi ${r.first_name}!`);
                  return (
                    <li key={i} className="person">
                      <div>
                        <b>{fullName(r)}</b>
                        <small className="muted">{[r.residence, r.answer].filter(Boolean).join(' · ')}</small>
                      </div>
                      {wa && (
                        <a className="chip-link" href={wa} target="_blank" rel="noopener noreferrer">
                          <Icon name="whatsapp" size={14} /> WhatsApp
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={async () => {
                  const { downloadPdf } = await import('@/lib/pdf');
                  await downloadPdf({
                    title: p.title,
                    subtitle: `${deptName(p.dept)} · registrations`,
                    facts: [
                      ['Registered', String(regs.length)],
                      ['Date', p.event_date ? formatDate(p.event_date) : 'TBA'],
                    ],
                    head: ['Name', 'Phone', 'Residence', p.question || 'Answer', 'Registered'],
                    rows: regs.map((r) => [fullName(r), r.whatsapp || r.phone, r.residence, r.answer, formatDate(r.created_at.slice(0, 10))]),
                    filename: `${p.title}-registrations`,
                  });
                }}
              >
                <Icon name="download" size={15} />
                <span>Download PDF</span>
              </button>
            </>
          )}
        </SiteModal>
      )}
    </article>
  );
}

function Composer({ dept, onPosted }: { dept: DeptKey; onPosted: () => void }) {
  const [kind, setKind] = useState<'announcement' | 'event'>('announcement');
  const [reg, setReg] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const get = (k: string) => String(fd.get(k) || '').trim();
    setBusy(true);
    setError('');
    setOk('');
    const row = {
      dept,
      kind,
      title: get('title'),
      body: get('body'),
      audience: get('audience') === 'everyone' ? 'everyone' : 'department',
      event_date: kind === 'event' ? get('event_date') || null : null,
      event_time: kind === 'event' ? get('event_time') : '',
      venue: kind === 'event' ? get('venue') : '',
      registration: kind === 'event' && reg,
      capacity: kind === 'event' && reg ? Math.max(0, Number(get('capacity')) || 0) : 0,
      question: kind === 'event' && reg ? get('question') : '',
    };
    const { error: err } = (await sb()?.from('dept_posts').insert(row)) ?? {};
    setBusy(false);
    if (err) return setError(errText(err));
    form.reset();
    setOk(kind === 'event' ? 'Event posted.' : 'Announcement posted.');
    onPosted();
  }

  return (
    <form className="form composer" onSubmit={submit}>
      <div className="seg" role="tablist" aria-label="What are you posting?">
        <button type="button" className={cx(kind === 'announcement' && 'is-on')} onClick={() => setKind('announcement')}>
          Announcement
        </button>
        <button type="button" className={cx(kind === 'event' && 'is-on')} onClick={() => setKind('event')}>
          Event
        </button>
      </div>
      <div className="form-grid">
        <label className="field field-wide">
          <span className="field-label">{kind === 'event' ? 'Event name' : 'Heading'}</span>
          <input name="title" required maxLength={160} />
        </label>
        <label className="field field-wide">
          <span className="field-label">{kind === 'event' ? 'What it is about' : 'Message'}</span>
          <textarea name="body" rows={3} maxLength={3000} />
        </label>
        {kind === 'event' && (
          <>
            <label className="field">
              <span className="field-label">Date</span>
              <input name="event_date" type="date" required />
            </label>
            <label className="field">
              <span className="field-label">Time</span>
              <input name="event_time" maxLength={40} placeholder="e.g. 17:00" />
            </label>
            <label className="field field-wide">
              <span className="field-label">Venue</span>
              <input name="venue" maxLength={120} />
            </label>
            <label className="check-inline field-wide">
              <input type="checkbox" checked={reg} onChange={(e) => setReg(e.target.checked)} />
              <span>Let people register for it</span>
            </label>
            {reg && (
              <>
                <label className="field">
                  <span className="field-label">Places (0 = no limit)</span>
                  <input name="capacity" type="number" min={0} max={100000} defaultValue={0} />
                </label>
                <label className="field">
                  <span className="field-label">Extra question (optional)</span>
                  <input name="question" maxLength={200} placeholder="e.g. Which part do you sing?" />
                </label>
              </>
            )}
          </>
        )}
        <label className="field field-wide">
          <span className="field-label">Who sees it</span>
          <select name="audience" defaultValue="department">
            <option value="department">My department only</option>
            <option value="everyone">Everyone on the website</option>
          </select>
        </label>
      </div>
      <div className="form-foot">
        <button className="btn btn-gold btn-sm" disabled={busy}>
          <span>{busy ? 'Posting…' : 'Post it'}</span>
        </button>
        {error && <p className="form-error">{error}</p>}
        {ok && <p className="form-ok">{ok}</p>}
      </div>
    </form>
  );
}

/** The department noticeboard: the head posts, the team reads and registers. */
export function DeptBoard({ dept, canPost, consentText }: { dept: DeptKey; canPost: boolean; consentText?: string }) {
  const [posts, setPosts] = useState<DeptPost[] | null>(null);
  const [writing, setWriting] = useState(false);
  const load = useCallback(async () => {
    const { data } = (await sb()?.from('dept_posts').select('*').eq('dept', dept).order('created_at', { ascending: false }).limit(50)) ?? {};
    setPosts((data as DeptPost[]) ?? []);
  }, [dept]);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section className="acct-card acct-wide">
      <div className="acct-card-head">
        <h2 className="h3">Noticeboard</h2>
        {canPost && (
          <button type="button" className="btn btn-soft btn-sm" onClick={() => setWriting((w) => !w)}>
            <Icon name={writing ? 'close' : 'plus'} size={15} />
            <span>{writing ? 'Close' : 'New announcement or event'}</span>
          </button>
        )}
      </div>
      {canPost && writing && (
        <Composer
          dept={dept}
          onPosted={() => {
            setWriting(false);
            void load();
          }}
        />
      )}
      {posts === null ? (
        <p className="muted">Loading…</p>
      ) : !posts.length ? (
        <p className="muted">{canPost ? 'Post your first announcement or event for your team.' : 'Nothing posted yet. Your head’s announcements and events show here.'}</p>
      ) : (
        <div className="post-list">
          {posts.map((p) => (
            <PostCard key={p.id} p={p} canManage={canPost} onChanged={load} consentText={consentText} />
          ))}
        </div>
      )}
    </section>
  );
}

/** Posts the heads marked "for everyone": on the Events page and the account overview. */
export function PublicDeptPosts({ consentText, heading }: { consentText?: string; heading?: string }) {
  const { enabled } = useMember();
  const [posts, setPosts] = useState<DeptPost[]>([]);
  useEffect(() => {
    const today = todayIn(TZ);
    sb()
      ?.from('dept_posts')
      .select('*')
      .eq('audience', 'everyone')
      .order('created_at', { ascending: false })
      .limit(20)
      .then(({ data }) => {
        const list = ((data as DeptPost[]) ?? []).filter(
          (p) => (p.kind === 'event' ? !p.event_date || p.event_date >= today : Date.now() - new Date(p.created_at).getTime() < 30 * 86400000),
        );
        setPosts(list);
      });
  }, []);
  if (!enabled || !posts.length) return null;
  return (
    <div className="public-posts">
      {heading && <h3 className="leaders-sub">{heading}</h3>}
      <div className="post-list post-grid">
        {posts.map((p) => (
          <PostCard key={p.id} p={p} canManage={false} onChanged={() => {}} consentText={consentText} />
        ))}
      </div>
    </div>
  );
}

/** The head of a department, with a WhatsApp button (signed-in people) for joining. */
export function useDeptHeads() {
  const [heads, setHeads] = useState<DeptHead[]>([]);
  const { userId } = useMember();
  useEffect(() => {
    void loadDeptHeads(true).then(setHeads);
  }, [userId]);
  return heads;
}

export function HeadChip({ head, text }: { head: DeptHead; text?: string }) {
  const wa = head.whatsapp ? whatsappLink(head.whatsapp, text || `Hi ${head.first_name}! I'd like to join the ${head.dept_name}.`) : '';
  return (
    <span className="head-chip">
      <span className="head-avatar">
        {head.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={head.photo} alt="" style={focusStyle(head.photo)} />
        ) : (
          head.first_name.slice(0, 1)
        )}
      </span>
      <span>
        <small>Head</small>
        <b>{fullName(head)}</b>
      </span>
      {wa && (
        <a className="chip-link" href={wa} target="_blank" rel="noopener noreferrer">
          <Icon name="whatsapp" size={14} /> WhatsApp
        </a>
      )}
    </span>
  );
}
