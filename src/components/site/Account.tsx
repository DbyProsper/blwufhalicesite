'use client';

// /account: sign in or create an account, the church profile (with consent), saved items,
// your responses, your department and settings. A short tour runs after the first sign-up.

import Link from 'next/link';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { EventItem, Gathering, Resource } from '@/lib/types';
import {
  DEPTS,
  FOUNDATION,
  ROLES,
  YEARS,
  deptName,
  errText,
  roleLabel,
  sb,
  signOutHere,
  type DeptKey,
  type Favorite,
  type Member,
} from '@/lib/members';
import { DAYS, formatTime } from '@/lib/schedule';
import { cx } from '@/lib/util';
import { Icon } from './icons';
import { useMember } from './Member';
import { AttendPanel, SiteModal } from './Church';
import { DepartmentArea } from './Departments';
import { PublicDeptPosts } from './DeptPosts';

export type AccountProps = {
  consentText: string;
  welcomeText: string;
  enabled: boolean;
  gatherings: Gathering[];
  events: EventItem[];
  resources: Resource[];
  siteName: string;
};

type Tab = 'home' | 'profile' | 'saved' | 'dept' | 'settings';

export function AccountApp(props: AccountProps) {
  const m = useMember();
  const [tab, setTab] = useState<Tab>('home');
  const [tour, setTour] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [linkError, setLinkError] = useState('');

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get('error') === 'link') setLinkError('That email link has expired or was already used. Please sign in, or ask for a new link.');
    if (q.get('reset') === '1') setRecovery(true);
    const t = q.get('tab') as Tab | null;
    if (t && ['home', 'profile', 'saved', 'dept', 'settings'].includes(t)) setTab(t);
    const c = sb();
    const sub = c?.auth.onAuthStateChange((event) => event === 'PASSWORD_RECOVERY' && setRecovery(true));
    return () => sub?.data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (m.member && !m.member.prefs?.toured) setTour(true);
  }, [m.member]);

  if (!m.enabled || !props.enabled) {
    return (
      <Shell title="Accounts are not switched on yet">
        <p className="muted">Ask a church admin to switch on member accounts.</p>
      </Shell>
    );
  }
  if (!m.ready) {
    return (
      <Shell title="My account">
        <p className="muted">Loading…</p>
      </Shell>
    );
  }
  if (recovery && m.userId) return <NewPassword onDone={() => setRecovery(false)} />;
  if (!m.userId) return <AuthPanel linkError={linkError} />;
  if (!m.member) {
    return (
      <Shell title="Welcome! Let’s set up your profile" intro="This is how the church knows you. It takes a minute, and you only do it once.">
        <ProfileForm consentText={props.consentText} onSaved={() => m.refresh()} />
      </Shell>
    );
  }

  const me = m.member;
  const hasDept = !!(m.myDept || m.ledDept || m.pendingDept || m.isAdmin || me.church_role === 'usher');
  const tabs: { id: Tab; label: string; icon: Parameters<typeof Icon>[0]['name'] }[] = [
    { id: 'home', label: 'Overview', icon: 'sparkle' },
    { id: 'profile', label: 'Profile', icon: 'user' },
    { id: 'saved', label: 'Saved', icon: 'heart' },
    { id: 'dept', label: hasDept ? 'My department' : 'Serve', icon: 'users' },
    { id: 'settings', label: 'Settings', icon: 'lock' },
  ];

  return (
    <div className="acct">
      <div className="acct-head">
        <span className="acct-avatar" aria-hidden="true">
          {me.first_name.slice(0, 1)}
          {me.surname.slice(0, 1)}
        </span>
        <div>
          <p className="eyebrow">My account</p>
          <h1 className="h2">Hi {me.first_name}!</h1>
          <p className="muted">
            {m.ledDept
              ? `Head of the ${deptName(m.ledDept)}`
              : me.church_role === 'dept-leader' && me.lead_dept
                ? `Head of the ${deptName(me.lead_dept)}`
                : roleLabel(me.church_role)}
            {me.role_status === 'pending' && (
              <span className="tag tag-warn">{me.church_role === 'dept-leader' ? 'waiting for an admin to approve' : 'waiting for the head to approve'}</span>
            )}
            {m.isAdmin && (
              <Link className="tag tag-gold" href="/admin">
                Admin ↗
              </Link>
            )}
          </p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm acct-signout" onClick={() => void signOutHere()}>
          <Icon name="logout" size={16} />
          <span>Sign out</span>
        </button>
      </div>

      <nav className="acct-tabs" aria-label="Account sections">
        {tabs.map((t) => (
          <button key={t.id} type="button" className={cx('acct-tab', tab === t.id && 'is-active')} onClick={() => setTab(t.id)} data-tour={`tab-${t.id}`}>
            <Icon name={t.icon} size={17} />
            <span>{t.label}</span>
          </button>
        ))}
      </nav>

      <div className="acct-body">
        {tab === 'home' && <Overview {...props} member={me} onTour={() => setTour(true)} go={setTab} />}
        {tab === 'profile' && (
          <section className="acct-card">
            <h2 className="h3">Your details</h2>
            <ProfileForm consentText={props.consentText} member={me} onSaved={() => m.refresh()} />
          </section>
        )}
        {tab === 'saved' && <Saved />}
        {tab === 'dept' && (
          <DepartmentArea
            resources={props.resources}
            gatherings={props.gatherings}
            events={props.events}
            consentText={props.consentText}
            onProfile={() => setTab('profile')}
          />
        )}
        {tab === 'settings' && <Settings />}
      </div>

      {tour && (
        <Tour
          name={me.first_name}
          welcome={props.welcomeText}
          onClose={() => {
            setTour(false);
            void m.savePrefs({ toured: true });
          }}
          go={(t) => {
            setTab(t);
          }}
        />
      )}
    </div>
  );
}

function Shell({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <div className="acct acct-narrow">
      <div className="acct-card acct-auth">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/blw-campus-crest.jpg" alt="" className="acct-crest" width={64} height={64} />
        <h1 className="h3">{title}</h1>
        {intro && <p className="muted">{intro}</p>}
        {children}
      </div>
    </div>
  );
}

/* ---------- sign in / sign up ---------- */

function AuthPanel({ linkError }: { linkError: string }) {
  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(linkError);
  const [message, setMessage] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    const c = sb();
    if (!c) return;
    setBusy(true);
    setError('');
    setMessage('');
    const origin = window.location.origin;
    try {
      if (mode === 'signin') {
        const { error: err } = await c.auth.signInWithPassword({ email, password });
        if (err) {
          throw new Error(
            /confirm/i.test(err.message)
              ? 'Please confirm your email first. Check your inbox for the link.'
              : /invalid/i.test(err.message)
                ? 'That email and password do not match.'
                : err.message,
          );
        }
      } else if (mode === 'signup') {
        if (password.length < 8) throw new Error('Use at least 8 characters for your password.');
        const { data, error: err } = await c.auth.signUp({ email, password, options: { emailRedirectTo: `${origin}/auth/callback?next=/account` } });
        if (err) throw new Error(/rate/i.test(err.message) ? 'Too many sign-ups right now. Please try again in a little while.' : err.message);
        if (!data.session) {
          setMessage('Almost there! Check your inbox and tap the link to confirm your email. Then come back here to finish your profile.');
          setPassword('');
        }
      } else {
        const { error: err } = await c.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/auth/callback?next=${encodeURIComponent('/account?reset=1')}` });
        if (err) throw new Error(err.message);
        setMessage('If that email has an account, a link to choose a new password is on its way.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell
      title={mode === 'signup' ? 'Create your free account' : mode === 'forgot' ? 'Forgot your password?' : 'Welcome back'}
      intro={
        mode === 'signup'
          ? 'Record your attendance in one tap, say you’re coming, save messages and videos, download media and join a department.'
          : mode === 'forgot'
            ? 'We’ll email you a link to choose a new one.'
            : 'Sign in to your BLW UFH Alice account.'
      }
    >
      {mode !== 'forgot' && (
        <div className="seg" role="tablist">
          <button type="button" role="tab" aria-selected={mode === 'signin'} className={cx(mode === 'signin' && 'is-active')} onClick={() => setMode('signin')}>
            Sign in
          </button>
          <button type="button" role="tab" aria-selected={mode === 'signup'} className={cx(mode === 'signup' && 'is-active')} onClick={() => setMode('signup')}>
            Create account
          </button>
        </div>
      )}
      <form className="form" onSubmit={submit}>
        <label className="field field-wide">
          <span className="field-label">Email</span>
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {mode !== 'forgot' && (
          <label className="field field-wide">
            <span className="field-label">Password</span>
            <input
              type="password"
              required
              minLength={mode === 'signup' ? 8 : undefined}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {mode === 'signup' && <span className="field-hint">At least 8 characters.</span>}
          </label>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {message && (
          <p className="form-ok" role="status">
            {message}
          </p>
        )}
        <button className="btn btn-gold btn-block" disabled={busy}>
          <span>{busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : mode === 'forgot' ? 'Email me a link' : 'Sign in'}</span>
        </button>
      </form>
      <p className="small muted center">
        {mode === 'forgot' ? (
          <button type="button" className="link-btn" onClick={() => setMode('signin')}>
            Back to sign in
          </button>
        ) : (
          <button type="button" className="link-btn" onClick={() => setMode('forgot')}>
            Forgot your password?
          </button>
        )}
      </p>
      <p className="small muted center">
        You can look around without an account. You need one to download media.{' '}
        <Link href="/privacy">How we look after your details</Link>
      </p>
    </Shell>
  );
}

function NewPassword({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <Shell title="Choose a new password">
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (pw.length < 8) return setError('Use at least 8 characters.');
          setBusy(true);
          const { error: err } = (await sb()?.auth.updateUser({ password: pw })) ?? {};
          setBusy(false);
          if (err) setError(err.message);
          else {
            window.history.replaceState(null, '', '/account');
            onDone();
          }
        }}
      >
        <label className="field field-wide">
          <span className="field-label">New password</span>
          <input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} required minLength={8} />
        </label>
        {error && <p className="form-error">{error}</p>}
        <button className="btn btn-gold btn-block" disabled={busy}>
          <span>{busy ? 'Saving…' : 'Save password'}</span>
        </button>
      </form>
    </Shell>
  );
}

/* ---------- profile ---------- */

function ProfileForm({ member, consentText, onSaved }: { member?: Member; consentText: string; onSaved: () => void }) {
  const [same, setSame] = useState(!member || !member.whatsapp || member.whatsapp === member.phone);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [role, setRole] = useState(member?.church_role || 'member');
  const { ledDept } = useMember();

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const get = (k: string) => String(fd.get(k) || '').trim();
    const p = {
      first_name: get('first_name'),
      surname: get('surname'),
      phone: get('phone'),
      whatsapp: same ? get('phone') : get('whatsapp'),
      student_email: get('student_email'),
      personal_email: get('personal_email'),
      residence: get('residence'),
      degree: get('degree'),
      year_level: get('year_level'),
      foundation_school: get('foundation_school'),
      church_role: ledDept ? member?.church_role || 'dept-leader' : get('church_role') || 'member',
      lead_dept: ledDept || (get('church_role') === 'dept-leader' ? get('lead_dept') : ''),
      consent: fd.get('consent') === 'on' || !!member?.consent_at,
    };
    setBusy(true);
    setError('');
    setOk('');
    try {
      const { error: err } = (await sb()?.rpc('save_profile', { p })) ?? {};
      if (err) throw err;
      setOk(
        !ledDept && p.church_role !== (member?.church_role || 'member') && !['member', 'fs-teacher'].includes(p.church_role)
          ? p.church_role === 'dept-leader'
            ? 'Saved. An admin will approve you as department head soon.'
            : 'Saved. The department head will approve your new role soon.'
          : 'Saved.',
      );
      onSaved();
    } catch (err) {
      setError(errText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="form profile-form" onSubmit={submit}>
      <div className="form-grid">
        <label className="field">
          <span className="field-label">Name</span>
          <input name="first_name" required maxLength={60} autoComplete="given-name" defaultValue={member?.first_name} />
        </label>
        <label className="field">
          <span className="field-label">Surname</span>
          <input name="surname" required maxLength={60} autoComplete="family-name" defaultValue={member?.surname} />
        </label>
        <label className="field">
          <span className="field-label">Contact number</span>
          <input name="phone" required maxLength={20} inputMode="tel" autoComplete="tel" placeholder="e.g. 071 234 5678" defaultValue={member?.phone} />
        </label>
        <div className="field">
          <span className="field-label">WhatsApp number</span>
          <label className="check-inline">
            <input type="checkbox" checked={same} onChange={(e) => setSame(e.target.checked)} />
            <span>Same as my contact number</span>
          </label>
          {!same && <input name="whatsapp" maxLength={20} inputMode="tel" placeholder="WhatsApp number" defaultValue={member?.whatsapp} aria-label="WhatsApp number" />}
        </div>
        <label className="field">
          <span className="field-label">Student email</span>
          <input name="student_email" type="email" maxLength={120} placeholder="e.g. 202412345@ufh.ac.za" defaultValue={member?.student_email} />
        </label>
        <label className="field">
          <span className="field-label">Personal email (optional)</span>
          <input name="personal_email" type="email" maxLength={120} defaultValue={member?.personal_email} />
        </label>
        <label className="field">
          <span className="field-label">Residence</span>
          <input name="residence" maxLength={80} placeholder="e.g. Tyali, Freedom Square, off campus" defaultValue={member?.residence} />
        </label>
        <label className="field">
          <span className="field-label">Degree</span>
          <input name="degree" maxLength={120} placeholder="e.g. BSc Agriculture" defaultValue={member?.degree} />
        </label>
        <label className="field">
          <span className="field-label">Year of study</span>
          <select name="year_level" defaultValue={member?.year_level || ''}>
            <option value="">Choose…</option>
            {YEARS.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">Finished Foundation School?</span>
          <select name="foundation_school" defaultValue={member?.foundation_school || ''}>
            <option value="">Choose…</option>
            {FOUNDATION.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        </label>
        {ledDept ? (
          <div className="field field-wide">
            <span className="field-label">Your role at church</span>
            <p className="role-locked">
              <Icon name="lock" size={15} /> Head of the {deptName(ledDept)}. Only an admin can change who heads a department.
            </p>
          </div>
        ) : (
        <>
        <label className="field field-wide">
          <span className="field-label">Your role at church</span>
          <select name="church_role" value={role} onChange={(e) => setRole(e.target.value as Member['church_role'])}>
            {ROLES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
          {role !== 'member' && role !== 'fs-teacher' && role !== member?.church_role && (
            <span className="field-hint">
              {role === 'dept-leader'
                ? 'An admin approves department heads. Until then you are listed as a member.'
                : DEPTS.some((d) => d.role === role)
                  ? 'The head of that department approves you. Until then its resources stay locked.'
                  : 'A leader confirms this role before it shows. Until then you are listed as a member.'}
            </span>
          )}
        </label>
        {role === 'dept-leader' && (
          <label className="field field-wide">
            <span className="field-label">Which department do you head?</span>
            <select name="lead_dept" required defaultValue={member?.lead_dept || ''}>
              <option value="">Choose…</option>
              {DEPTS.map((d) => (
                <option key={d.key} value={d.key}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
        )}
        </>
        )}
      </div>
      {!member?.consent_at && (
        <label className="consent">
          <input type="checkbox" name="consent" required />
          <span>
            {consentText} <Link href="/privacy">Read the privacy policy</Link>
          </span>
        </label>
      )}
      <div className="form-foot">
        <button className="btn btn-gold" disabled={busy}>
          <span>{busy ? 'Saving…' : member ? 'Save changes' : 'Save my profile'}</span>
          <Icon name="arrow" size={18} />
        </button>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {ok && (
          <p className="form-ok" role="status">
            {ok}
          </p>
        )}
      </div>
    </form>
  );
}

/* ---------- overview ---------- */

type MyRsvp = { gathering_id: string; kind: string; date: string };

function Overview({
  member,
  consentText,
  gatherings,
  events,
  onTour,
  go,
}: AccountProps & { member: Member; onTour: () => void; go: (t: Tab) => void }) {
  const [rsvps, setRsvps] = useState<MyRsvp[] | null>(null);
  const [regs, setRegs] = useState<string[]>([]);
  const [history, setHistory] = useState<{ service_title: string; service_date: string }[]>([]);

  useEffect(() => {
    const c = sb();
    if (!c) return;
    c.rpc('my_rsvps').then(({ data }: { data: unknown }) => setRsvps((data as MyRsvp[]) ?? []));
    c.rpc('my_registrations').then(({ data }: { data: unknown }) => setRegs((data as string[]) ?? []));
    c.from('attendance')
      .select('service_title, service_date')
      .eq('member_id', member.id)
      .order('service_date', { ascending: false })
      .limit(8)
      .then(({ data }: { data: { service_title: string; service_date: string }[] | null }) => setHistory(data ?? []));
  }, [member.id]);

  const gName = (id: string) => gatherings.find((g) => g.id === id);
  const myEvents = events.filter((e) => regs.includes(e.id));

  return (
    <div className="acct-grid">
      <section className="acct-card acct-attend">
        <AttendPanel heading="Record your attendance" />
      </section>

      <section className="acct-card acct-wide acct-public-posts">
        <PublicDeptPosts heading="From our departments" consentText={consentText} />
      </section>

      <section className="acct-card">
        <h2 className="h3">Coming up for you</h2>
        {rsvps === null ? (
          <p className="muted">Loading…</p>
        ) : !rsvps.length && !myEvents.length ? (
          <p className="muted">
            Nothing yet. Tap <b>I will be there!</b> or <b>Please remind me</b> on any <Link href="/gatherings">gathering</Link>.
          </p>
        ) : (
          <ul className="acct-list">
            {rsvps.map((r) => {
              const g = gName(r.gathering_id);
              return (
                <li key={r.gathering_id + r.kind}>
                  <Icon name={r.kind === 'remind' ? 'bell' : 'check'} size={16} />
                  <span>
                    <b>{g?.name || 'Gathering'}</b> {r.kind === 'remind' ? '· reminder on' : '· you’re coming'}
                    <small>
                      {new Date(`${r.date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}
                      {g ? ` · ${formatTime(g.time)}` : ''}
                    </small>
                  </span>
                </li>
              );
            })}
            {myEvents.map((e) => (
              <li key={e.id}>
                <Icon name="calendar" size={16} />
                <span>
                  <b>{e.title}</b> · registered
                  <small>{e.date || 'Date to be announced'}</small>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="acct-card">
        <h2 className="h3">Your attendance</h2>
        {!history.length ? (
          <p className="muted">When you mark yourself present, it shows here.</p>
        ) : (
          <ul className="acct-list">
            {history.map((h, i) => (
              <li key={i}>
                <Icon name="check" size={16} />
                <span>
                  <b>{h.service_title}</b>
                  <small>{new Date(`${h.service_date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })}</small>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="acct-card">
        <h2 className="h3">Every week</h2>
        <ul className="acct-list">
          {gatherings.map((g) => (
            <li key={g.id}>
              <Icon name="clock" size={16} />
              <span>
                <b>{g.name}</b>
                <small>
                  {DAYS[g.day]} · {formatTime(g.time)}
                  {g.venue ? ` · ${g.venue}` : ''}
                </small>
              </span>
            </li>
          ))}
        </ul>
        <div className="btn-row">
          <a className="btn btn-soft btn-sm" href="/api/ics?g=all">
            <Icon name="calendar" size={16} />
            <span>Add all to my calendar</span>
          </a>
          <button type="button" className="btn btn-text btn-sm" onClick={onTour}>
            Take the tour again
          </button>
          <button type="button" className="btn btn-text btn-sm" onClick={() => go('dept')}>
            Join a department →
          </button>
        </div>
      </section>
    </div>
  );
}

/* ---------- saved ---------- */

/** The YouTube video a saved item points to, from its key ("yt:ID") or its address. */
function savedYoutubeId(f: Favorite): string {
  const fromKey = f.item_key.match(/^yt:([\w-]{11})$/)?.[1];
  if (fromKey) return fromKey;
  const fromUrl = (f.url || '').match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/)?.[1];
  return fromUrl || '';
}

/** Saved videos play in the Watch section on the Media page, not on YouTube. */
const watchLink = (id: string, title: string) => `/media?v=${id}&t=${encodeURIComponent(title.slice(0, 140))}#watch`;

function Saved() {
  const { favorites, toggleSave } = useMember();
  const [play, setPlay] = useState<Favorite | null>(null);
  if (!favorites.length) {
    return (
      <section className="acct-card">
        <h2 className="h3">Saved</h2>
        <p className="muted">
          Tap the <Icon name="heart" size={14} /> on any video or message to keep it here. Find them on the <Link href="/media">Media</Link> page.
        </p>
      </section>
    );
  }
  return (
    <section className="acct-card">
      <h2 className="h3">Saved ({favorites.length})</h2>
      <ul className="saved-grid">
        {favorites.map((f) => {
          const yt = savedYoutubeId(f);
          const thumb = yt ? `https://i.ytimg.com/vi/${yt}/mqdefault.jpg` : f.image;
          const internal = !yt && f.url?.startsWith('/');
          const playable = !yt && f.kind === 'video' && !!f.url;
          return (
            <li key={f.item_key} className="saved-item">
              {yt ? (
                <Link className="saved-thumb" href={watchLink(yt, f.title)} aria-label={`Play ${f.title}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={thumb} alt="" loading="lazy" />
                  <span className="video-play">
                    <Icon name="play" size={16} />
                  </span>
                </Link>
              ) : thumb ? (
                <span className="saved-thumb">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={thumb} alt="" loading="lazy" />
                </span>
              ) : (
                <span className="saved-thumb saved-glyph">
                  <Icon name={f.kind === 'video' ? 'play' : 'bookmark'} size={22} />
                </span>
              )}
              <div>
                <b>{f.title}</b>
                <small className="muted">{yt ? 'Video' : f.kind === 'video' ? 'Video' : f.kind}</small>
                <div className="btn-row">
                  {yt ? (
                    <Link className="chip-link" href={watchLink(yt, f.title)}>
                      <Icon name="play" size={13} /> Watch
                    </Link>
                  ) : playable ? (
                    <button type="button" className="chip-link" onClick={() => setPlay(f)}>
                      <Icon name="play" size={13} /> Watch
                    </button>
                  ) : internal ? (
                    <Link className="chip-link" href={f.url}>
                      Open
                    </Link>
                  ) : null}
                  <button type="button" className="chip-link" onClick={() => toggleSave(f)}>
                    Remove
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {play && (
        <SiteModal title={play.title} onClose={() => setPlay(null)}>
          <div className="video-modal">
            <video src={play.url} controls autoPlay playsInline />
          </div>
        </SiteModal>
      )}
    </section>
  );
}

/* ---------- settings ---------- */

function Settings() {
  const { member, email, savePrefs } = useMember();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  const theme = (member?.prefs?.theme as string) || 'device';
  const reminders = member?.prefs?.whatsappReminders !== false;

  return (
    <div className="acct-grid">
      <section className="acct-card">
        <h2 className="h3">Preferences</h2>
        <p className="muted small">These are remembered on every phone or computer you sign in on.</p>
        <div className="field">
          <span className="field-label">Look</span>
          <div className="seg">
            {(['dark', 'light'] as const).map((t) => (
              <button
                key={t}
                type="button"
                className={cx(theme === t && 'is-active')}
                onClick={() => {
                  document.documentElement.dataset.theme = t;
                  try {
                    localStorage.setItem('blw-theme', t);
                  } catch {}
                  void savePrefs({ theme: t });
                }}
              >
                {t === 'dark' ? 'Dark' : 'Light'}
              </button>
            ))}
          </div>
        </div>
        <label className="check-inline">
          <input type="checkbox" checked={reminders} onChange={(e) => savePrefs({ whatsappReminders: e.target.checked })} />
          <span>Leaders may send me reminders on WhatsApp</span>
        </label>
      </section>

      <section className="acct-card">
        <h2 className="h3">Account</h2>
        <p className="muted small">Signed in as {email}</p>
        <div className="btn-row">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => void signOutHere('/')}
          >
            <Icon name="logout" size={16} />
            <span>Sign out</span>
          </button>
          <button type="button" className="btn btn-text btn-sm danger-text" onClick={() => setConfirm(true)}>
            Delete my account
          </button>
        </div>
        <p className="small muted">
          <Link href="/privacy">Privacy policy</Link> · You can ask us to delete your details at any time.
        </p>
      </section>

      {confirm && (
        <SiteModal title="Delete your account?" onClose={() => setConfirm(false)}>
          <p>
            This permanently deletes your account, your profile, your attendance history, your responses and saved items. It cannot be undone.
          </p>
          {error && <p className="form-error">{error}</p>}
          <div className="btn-row">
            <button type="button" className="btn btn-ghost" onClick={() => setConfirm(false)}>
              Keep my account
            </button>
            <button
              type="button"
              className="btn btn-danger"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError('');
                const c = sb();
                const { error: err } = (await c?.rpc('delete_my_account')) ?? {};
                if (err) {
                  setError(errText(err));
                  setBusy(false);
                  return;
                }
                await signOutHere('/');
              }}
            >
              {busy ? 'Deleting…' : 'Delete permanently'}
            </button>
          </div>
        </SiteModal>
      )}
    </div>
  );
}

/* ---------- onboarding tour ---------- */

const TOUR: { title: string; text: string; icon: Parameters<typeof Icon>[0]['name']; link?: { href: string; label: string }; tab?: Tab }[] = [
  {
    title: 'Record your own attendance',
    text: 'At every gathering, open the site and tap “I’m here” (on your account page or at /attend). One tap: your details come from your profile.',
    icon: 'check',
    link: { href: '/attend', label: 'See the register' },
  },
  {
    title: '“I will be there!” and “Please remind me”',
    text: 'Every weekly gathering has these two buttons. Tell us you’re coming, or ask for a reminder before it starts.',
    icon: 'bell',
    link: { href: '/gatherings', label: 'See the gatherings' },
  },
  {
    title: 'Register for events',
    text: 'Special programmes have a Register button. Your place is saved with your profile.',
    icon: 'calendar',
    link: { href: '/events', label: 'See events' },
  },
  {
    title: 'Save and download',
    text: 'Tap the heart on any video or message to keep it under Saved. Signed-in members can download media.',
    icon: 'heart',
    link: { href: '/media', label: 'Open Media' },
  },
  {
    title: 'Serve in a department',
    text: 'Ask to join the Ushers, Technical team, LoveWorld Singers or Prayer team. The leader will contact you, and you’ll get your team’s resources here.',
    icon: 'users',
    tab: 'dept',
  },
  {
    title: 'Your preferences follow you',
    text: 'Light or dark mode and your saved items are remembered on every device you sign in on.',
    icon: 'sparkle',
    tab: 'settings',
  },
];

function Tour({ name, welcome, onClose, go }: { name: string; welcome: string; onClose: () => void; go: (t: Tab) => void }) {
  const [i, setI] = useState(-1);
  const step = i >= 0 ? TOUR[i] : null;
  return (
    <SiteModal title={i < 0 ? `Welcome, ${name}!` : `${i + 1} of ${TOUR.length}`} onClose={onClose}>
      <div className="tour">
        {!step ? (
          <>
            <span className="tour-icon">
              <Icon name="sparkle" size={30} />
            </span>
            <p className="lead">{welcome || 'Welcome to the family! Here is everything your account can do.'}</p>
            <p className="muted">A quick tour: six things, about a minute.</p>
          </>
        ) : (
          <>
            <span className="tour-icon">
              <Icon name={step.icon} size={30} />
            </span>
            <h3 className="h3">{step.title}</h3>
            <p>{step.text}</p>
            {step.link && (
              <Link href={step.link.href} className="chip-link" onClick={onClose}>
                {step.link.label} →
              </Link>
            )}
            {step.tab && (
              <button type="button" className="chip-link" onClick={() => go(step.tab!)}>
                Show me →
              </button>
            )}
          </>
        )}
        <div className="tour-dots" aria-hidden="true">
          {TOUR.map((_, j) => (
            <span key={j} className={cx(j === i && 'is-on', j < i && 'is-done')} />
          ))}
        </div>
        <div className="btn-row tour-actions">
          <button type="button" className="btn btn-text" onClick={onClose}>
            {i < TOUR.length - 1 ? 'Skip' : ''}
          </button>
          {i > -1 && (
            <button type="button" className="btn btn-ghost" onClick={() => setI(i - 1)}>
              Back
            </button>
          )}
          <button type="button" className="btn btn-gold" onClick={() => (i >= TOUR.length - 1 ? onClose() : setI(i + 1))}>
            <span>{i < 0 ? 'Show me' : i >= TOUR.length - 1 ? 'Done' : 'Next'}</span>
          </button>
        </div>
      </div>
    </SiteModal>
  );
}

export const DEPT_KEYS: DeptKey[] = DEPTS.map((d) => d.key);
