'use client';

// "I will be there!", "Please remind me", event registration and the attendance register.
// Signed-in members respond with one tap; guests give their name and number once (kept on this device).

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { EventItem, Gathering } from '@/lib/types';
import { DAYS, formatTime, gatheringMins } from '@/lib/schedule';
import { type Guest, errText, loadGuest, saveGuest, sb } from '@/lib/members';
import { cx, focusStyle } from '@/lib/util';
import { Icon } from './icons';
import { useMember } from './Member';

/* ---------- a small modal ---------- */

export function SiteModal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.documentElement.classList.add('modal-open');
    box.current?.querySelector<HTMLElement>('input,button,select,textarea')?.focus();
    return () => {
      window.removeEventListener('keydown', onKey);
      document.documentElement.classList.remove('modal-open');
    };
  }, [onClose]);
  return createPortal(
    <div className="s-modal-wrap" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="s-modal" role="dialog" aria-modal="true" aria-label={title} ref={box}>
        <div className="s-modal-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <Icon name="close" size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/* ---------- guest details ---------- */

const CONSENT_FALLBACK =
  'I agree that BLW UFH Alice may keep these details for the church register and contact me about gatherings, as set out in the privacy policy.';

export function GuestForm({
  intro,
  button,
  consentText,
  extra,
  onSubmit,
}: {
  intro?: ReactNode;
  button: string;
  consentText?: string;
  extra?: ReactNode;
  onSubmit: (g: Guest & { consent: boolean }, form: FormData) => Promise<void>;
}) {
  const saved = typeof window !== 'undefined' ? loadGuest() : null;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const g: Guest = {
      first_name: String(fd.get('first_name') || '').trim(),
      surname: String(fd.get('surname') || '').trim(),
      phone: String(fd.get('phone') || '').trim(),
      residence: String(fd.get('residence') || '').trim(),
    };
    setBusy(true);
    setError('');
    try {
      await onSubmit({ ...g, consent: fd.get('consent') === 'on' }, fd);
      saveGuest(g);
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="form" onSubmit={submit}>
      {intro && <p className="muted">{intro}</p>}
      <div className="form-grid">
        <label className="field">
          <span className="field-label">Name</span>
          <input name="first_name" required maxLength={60} autoComplete="given-name" defaultValue={saved?.first_name} />
        </label>
        <label className="field">
          <span className="field-label">Surname</span>
          <input name="surname" required maxLength={60} autoComplete="family-name" defaultValue={saved?.surname} />
        </label>
        <label className="field">
          <span className="field-label">Contact number</span>
          <input name="phone" required maxLength={20} inputMode="tel" autoComplete="tel" placeholder="e.g. 071 234 5678" defaultValue={saved?.phone} />
        </label>
        <label className="field">
          <span className="field-label">Residence (optional)</span>
          <input name="residence" maxLength={80} defaultValue={saved?.residence} />
        </label>
        {extra}
      </div>
      <label className="consent">
        <input type="checkbox" name="consent" required defaultChecked={!!saved} />
        <span>
          {consentText || CONSENT_FALLBACK} <Link href="/privacy">Privacy policy</Link>
        </span>
      </label>
      <div className="form-foot">
        <button className="btn btn-gold" type="submit" disabled={busy}>
          <span>{busy ? 'Sending…' : button}</span>
          <Icon name="arrow" size={18} />
        </button>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </div>
      <p className="small muted">
        Have an account? <Link href="/account">Sign in</Link> and next time it is one tap.
      </p>
    </form>
  );
}

/* ---------- shared lookups (one request per page) ---------- */

let rsvpCache: Promise<{ gathering_id: string; kind: string }[]> | null = null;
function myRsvps(): Promise<{ gathering_id: string; kind: string }[]> {
  const c = sb();
  if (!c) return Promise.resolve([]);
  if (!rsvpCache) {
    rsvpCache = (async () => {
      const { data } = await c.rpc('my_rsvps');
      return (data as { gathering_id: string; kind: string }[]) ?? [];
    })();
  }
  return rsvpCache;
}

let countCache: Promise<Record<string, number>> | null = null;
function eventCounts(): Promise<Record<string, number>> {
  const c = sb();
  if (!c) return Promise.resolve({});
  if (!countCache) {
    countCache = (async () => {
      const { data } = await c.rpc('event_counts');
      return (data as Record<string, number>) ?? {};
    })();
  }
  return countCache;
}

/* ---------- gatherings ---------- */

type Kind = 'attending' | 'remind';
const LABELS: Record<Kind, { off: string; on: string; icon: 'check' | 'bell' }> = {
  attending: { off: 'I will be there!', on: 'You’re coming ✓', icon: 'check' },
  remind: { off: 'Please remind me', on: 'We’ll remind you ✓', icon: 'bell' },
};

export function GatheringActions({ g, consentText }: { g: Gathering; consentText?: string }) {
  const { enabled, ready, userId, member } = useMember();
  const [on, setOn] = useState<Record<Kind, boolean>>({ attending: false, remind: false });
  const [busy, setBusy] = useState<Kind | null>(null);
  const [ask, setAsk] = useState<Kind | null>(null);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!ready || !member) return;
    let alive = true;
    myRsvps().then((list) => {
      if (!alive) return;
      setOn({
        attending: list.some((r) => r.gathering_id === g.id && r.kind === 'attending'),
        remind: list.some((r) => r.gathering_id === g.id && r.kind === 'remind'),
      });
    });
    return () => {
      alive = false;
    };
  }, [ready, member, g.id]);

  if (!enabled) return null;

  async function send(kind: Kind, guest?: Guest & { consent: boolean }) {
    const c = sb();
    if (!c) return;
    const off = !guest && on[kind];
    const { data, error } = await c.rpc('rsvp', { p: { gathering_id: g.id, kind, off, ...(guest || {}) } });
    if (error) throw error;
    rsvpCache = null;
    setOn((cur) => ({ ...cur, [kind]: !off }));
    const when = (data as { date?: string })?.date;
    setNote(
      off
        ? ''
        : kind === 'attending'
          ? `See you${when ? ` on ${new Date(`${when}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}` : ''}!`
          : 'We will send you a reminder before it starts.',
    );
  }

  async function tap(kind: Kind) {
    if (userId && !member) {
      window.location.assign('/account');
      return;
    }
    if (!userId) {
      setAsk(kind);
      return;
    }
    setBusy(kind);
    try {
      await send(kind);
    } catch (e) {
      setNote(errText(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="rsvp" data-tour="rsvp">
      <div className="rsvp-row">
        {(Object.keys(LABELS) as Kind[]).map((k) => (
          <button
            key={k}
            type="button"
            className={cx('rsvp-btn', on[k] && 'is-on', k === 'attending' && 'rsvp-main')}
            onClick={() => tap(k)}
            disabled={busy === k}
            aria-pressed={on[k]}
          >
            <Icon name={LABELS[k].icon} size={15} />
            <span>{busy === k ? '…' : on[k] ? LABELS[k].on : LABELS[k].off}</span>
          </button>
        ))}
      </div>
      {note && (
        <p className="rsvp-note" role="status">
          {note}
        </p>
      )}
      {ask && (
        <SiteModal title={ask === 'attending' ? `Coming to ${g.name}?` : `Remind me about ${g.name}`} onClose={() => setAsk(null)}>
          <GuestForm
            intro={`${DAYS[g.day]} at ${formatTime(g.time)}. Tell us who you are so we can welcome you${ask === 'remind' ? ' and remind you' : ''}.`}
            button={ask === 'attending' ? 'I will be there!' : 'Remind me'}
            consentText={consentText}
            onSubmit={async (guest) => {
              await send(ask, guest);
              setAsk(null);
            }}
          />
        </SiteModal>
      )}
    </div>
  );
}

/** A gathering's picture for this week; it disappears once that gathering has ended. */
export function GatheringPicture({ g, timeZone }: { g: Gathering; timeZone: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!g.image?.src) return;
    const now = new Date();
    const local = new Date(now.toLocaleString('en-US', { timeZone }));
    let end: Date;
    if (g.imageDate) {
      end = new Date(`${g.imageDate}T${g.time || '00:00'}:00`);
    } else {
      // No date: until the next time this gathering ends.
      end = new Date(local);
      end.setDate(local.getDate() + ((g.day - local.getDay() + 7) % 7));
      const [h, m] = (g.time || '00:00').split(':').map(Number);
      end.setHours(h, m, 0, 0);
      if (end.getTime() + gatheringMins(g) * 60000 < local.getTime()) end.setDate(end.getDate() + 7);
    }
    setShow(local.getTime() < end.getTime() + gatheringMins(g) * 60000);
  }, [g, timeZone]);
  if (!show || !g.image?.src) return null;
  return (
    <span className="gather-pic">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={g.image.src} alt={g.image.alt || g.name} loading="lazy" style={focusStyle(g.image.src)} />
    </span>
  );
}

/* ---------- events ---------- */

export function EventRegister({ e, consentText, today }: { e: EventItem; consentText?: string; today: string }) {
  const { enabled, ready, userId, member } = useMember();
  const reg = e.registration;
  const [count, setCount] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!reg?.enabled) return;
    eventCounts().then((c) => setCount(c[e.id] ?? 0));
  }, [reg?.enabled, e.id]);

  useEffect(() => {
    if (!ready || !member || !reg?.enabled) return;
    sb()
      ?.rpc('my_registrations')
      .then(({ data }: { data: unknown }) => setDone(Array.isArray(data) && data.includes(e.id)));
  }, [ready, member, reg?.enabled, e.id]);

  if (!enabled || !reg?.enabled) return null;
  const closes = reg.closes || e.date;
  const closed = !!closes && today > closes;
  const full = reg.capacity > 0 && count !== null && count >= reg.capacity;
  const left = reg.capacity > 0 && count !== null ? Math.max(0, reg.capacity - count) : null;

  async function register(guest?: Guest & { consent: boolean }, answer = '') {
    const c = sb();
    if (!c) return;
    const { data, error: err } = await c.rpc('register_event', { p: { event_id: e.id, answer, ...(guest || {}) } });
    if (err) throw err;
    countCache = null;
    setCount((data as { count?: number })?.count ?? count);
    setDone(true);
    setOpen(false);
  }

  if (done) {
    return (
      <span className="reg-done">
        <Icon name="check" size={15} /> You’re registered
      </span>
    );
  }
  return (
    <div className="reg">
      <button
        type="button"
        className="btn btn-gold btn-sm"
        disabled={closed || full}
        onClick={() => {
          if (userId && !member) return window.location.assign('/account');
          setError('');
          setOpen(true);
        }}
      >
        <span>{closed ? 'Registration closed' : full ? 'Fully booked' : 'Register'}</span>
      </button>
      {left !== null && !closed && !full && <span className="small muted">{left} place{left === 1 ? '' : 's'} left</span>}
      {open && (
        <SiteModal title={`Register for ${e.title}`} onClose={() => setOpen(false)}>
          {member ? (
            <form
              className="form"
              onSubmit={async (ev) => {
                ev.preventDefault();
                setBusy(true);
                setError('');
                try {
                  await register(undefined, String(new FormData(ev.currentTarget).get('answer') || ''));
                } catch (err) {
                  setError(errText(err));
                } finally {
                  setBusy(false);
                }
              }}
            >
              <p className="muted">
                Registering as <b>{member.first_name} {member.surname}</b>.
              </p>
              {reg.question && (
                <label className="field field-wide">
                  <span className="field-label">{reg.question}</span>
                  <input name="answer" maxLength={600} />
                </label>
              )}
              <div className="form-foot">
                <button className="btn btn-gold" disabled={busy}>
                  <span>{busy ? 'Registering…' : 'Confirm registration'}</span>
                </button>
                {error && <p className="form-error">{error}</p>}
              </div>
            </form>
          ) : (
            <GuestForm
              button="Register"
              consentText={consentText}
              extra={
                reg.question ? (
                  <label className="field field-wide">
                    <span className="field-label">{reg.question}</span>
                    <input name="answer" maxLength={600} />
                  </label>
                ) : undefined
              }
              onSubmit={async (guest, fd) => register(guest, String(fd.get('answer') || ''))}
            />
          )}
        </SiteModal>
      )}
    </div>
  );
}

/* ---------- attendance register ---------- */

/** live = it has started; false = the register is open in the 15 minutes before. */
type Open = { type: 'gathering' | 'event'; id: string; title: string; live?: boolean };
const openLabel = (s: Open) => (s.live === false ? 'Starting soon' : s.type === 'event' ? 'Event on now' : 'On now');

/** What is open for attendance right now (one request per page, refreshed every few minutes). */
let openCache: { at: number; p: Promise<Open[]> } | null = null;
export function openServices(): Promise<Open[]> {
  const c = sb();
  if (!c) return Promise.resolve([]);
  if (!openCache || Date.now() - openCache.at > 120_000) {
    openCache = {
      at: Date.now(),
      p: (async () => {
        const { data } = await c.rpc('open_services');
        return (data as Open[]) ?? [];
      })(),
    };
  }
  return openCache.p;
}

/** Re-checks every two minutes so the button appears as soon as the register opens. */
export function useOpenServices(): Open[] | null {
  const [open, setOpen] = useState<Open[] | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => openServices().then((l) => alive && setOpen(l));
    load();
    const t = window.setInterval(load, 120_000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, []);
  return open;
}

const DONE_KEY = 'blw-attended';
function loadDone(): Record<string, string> {
  try {
    const v = JSON.parse(sessionStorage.getItem(DONE_KEY) || '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}
function saveDone(d: Record<string, string>) {
  try {
    sessionStorage.setItem(DONE_KEY, JSON.stringify(d));
    window.dispatchEvent(new Event('blw-attended'));
  } catch {
    /* private mode */
  }
}

/** A floating "on now: record attendance" button, shown on every page while a register is open. */
export function LiveAttend({ consentText }: { consentText?: string }) {
  const { enabled } = useMember();
  const open = useOpenServices();
  const [done, setDone] = useState<Record<string, string>>({});
  const [shown, setShown] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [onAttend, setOnAttend] = useState(false);

  useEffect(() => {
    setDone(loadDone());
    setOnAttend(window.location.pathname.startsWith('/attend'));
    const sync = () => setDone(loadDone());
    window.addEventListener('blw-attended', sync);
    return () => window.removeEventListener('blw-attended', sync);
  }, []);

  if (!enabled || !open || onAttend) return null;
  const left = open.filter((s) => !done[s.id]);
  if (left.length === 0 && !shown) return null;
  const first = left[0];

  return (
    <>
      {first && !hidden && (
        <div className="live-attend" role="region" aria-label="Attendance register is open">
          <span className="live-dot" aria-hidden="true" />
          <span className="live-attend-text">
            <small>{left.length > 1 ? (left.some((s) => s.live !== false) ? `${left.length} on now` : 'Starting soon') : openLabel(first)}</small>
            <strong>{left.length > 1 ? left.map((s) => s.title).join(' · ') : first.title}</strong>
          </span>
          <button type="button" className="btn btn-gold" onClick={() => setShown(true)}>
            <Icon name="check" size={18} />
            <span>Record attendance</span>
          </button>
          <button type="button" className="icon-btn live-attend-x" aria-label="Hide" onClick={() => setHidden(true)}>
            <Icon name="close" size={16} />
          </button>
        </div>
      )}
      {shown && (
        <SiteModal title="Record attendance" onClose={() => setShown(false)}>
          <AttendPanel consentText={consentText} />
        </SiteModal>
      )}
    </>
  );
}

/** The register button inside a gathering or event card, only while that one is open. */
export function AttendNow({ id, consentText }: { id: string; consentText?: string }) {
  const { enabled } = useMember();
  const open = useOpenServices();
  const [shown, setShown] = useState(false);
  const [done, setDone] = useState<Record<string, string>>({});
  useEffect(() => {
    setDone(loadDone());
    const sync = () => setDone(loadDone());
    window.addEventListener('blw-attended', sync);
    return () => window.removeEventListener('blw-attended', sync);
  }, []);
  const s = open?.find((x) => x.id === id);
  if (!enabled || !s) return null;
  return (
    <div className="attend-now">
      {done[id] ? (
        <span className="reg-done">
          <Icon name="check" size={16} /> You’re marked present
        </span>
      ) : (
        <button type="button" className="btn btn-gold attend-now-btn" onClick={() => setShown(true)}>
          <span className="live-dot" aria-hidden="true" />
          <span>{openLabel(s)} · Record attendance</span>
        </button>
      )}
      {shown && (
        <SiteModal title="Record attendance" onClose={() => setShown(false)}>
          <AttendPanel consentText={consentText} only={id} />
        </SiteModal>
      )}
    </div>
  );
}

export function AttendPanel({
  heading,
  text,
  consentText,
  nextLabel,
  only,
}: {
  heading?: string;
  text?: string;
  consentText?: string;
  nextLabel?: string;
  only?: string;
}) {
  const { enabled, ready, userId, member } = useMember();
  const [open, setOpen] = useState<Open[] | null>(null);
  const [done, setDone] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [guestFor, setGuestFor] = useState<Open | null>(null);

  useEffect(() => {
    setDone(loadDone());
    openServices().then((list) => {
      if (only) return setOpen(list.filter((s) => s.id === only));
      const want = new URLSearchParams(window.location.search).get('g');
      setOpen(want && list.length > 1 ? [...list.filter((s) => s.id === want), ...list.filter((s) => s.id !== want)] : list);
    });
  }, [only]);

  if (!enabled) return <p className="muted">The attendance register needs the church database.</p>;

  async function record(s: Open, guest?: Guest & { consent: boolean }) {
    const c = sb();
    if (!c) return;
    const { data, error: err } = await c.rpc('record_attendance', { p: { type: s.type, id: s.id, ...(guest || {}) } });
    if (err) throw err;
    const next = { ...loadDone(), [s.id]: (data as { status: string }).status };
    setDone(next);
    saveDone(next);
  }

  async function tap(s: Open) {
    setError('');
    if (userId && !member) return window.location.assign('/account');
    if (!userId) return setGuestFor(s);
    setBusy(s.id);
    try {
      await record(s);
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="attend" data-tour="attend">
      {heading && <h2 className="h3">{heading}</h2>}
      {text && <p className="muted">{text}</p>}
      {open === null || !ready ? (
        <p className="muted">Checking what’s on…</p>
      ) : open.length === 0 ? (
        <div className="attend-empty">
          <Icon name="clock" size={22} />
          <p>
            The register opens 15 minutes before each gathering and closes when it ends.
            {nextLabel ? ` Next up: ${nextLabel}.` : ''}
          </p>
        </div>
      ) : (
        <ul className="attend-list">
          {open.map((s) => (
            <li key={s.type + s.id} className={cx('attend-item', done[s.id] && 'is-done')}>
              <div>
                <small>{openLabel(s)}</small>
                <strong>{s.title}</strong>
              </div>
              {done[s.id] ? (
                <span className="reg-done">
                  <Icon name="check" size={16} /> {done[s.id] === 'already' ? 'Already marked present' : 'You’re marked present'}
                </span>
              ) : (
                <button type="button" className="btn btn-gold" onClick={() => tap(s)} disabled={busy === s.id}>
                  <Icon name="check" size={18} />
                  <span>{busy === s.id ? 'Recording…' : member ? 'I’m here' : 'Mark me present'}</span>
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {error && <p className="form-error">{error}</p>}
      {member && <p className="small muted">Signed in as {member.first_name}: your details come from your profile.</p>}
      {guestFor && (
        <SiteModal title={`You’re at ${guestFor.title}`} onClose={() => setGuestFor(null)}>
          <GuestForm
            intro="Just your contact details. Nothing else."
            button="Mark me present"
            consentText={consentText}
            onSubmit={async (guest) => {
              await record(guestFor, guest);
              setGuestFor(null);
            }}
          />
        </SiteModal>
      )}
    </div>
  );
}
