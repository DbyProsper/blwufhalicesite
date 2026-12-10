'use client';

// "I'm new here": pick a gathering → tell us who you are → all set (calendar, WhatsApp, account).
// The visit lands in the admin Inbox and, when the database is on, as an "I will be there" response.

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Gathering } from '@/lib/types';
import { DAYS, formatTime } from '@/lib/schedule';
import { loadGuest, saveGuest, sb } from '@/lib/members';
import { cx } from '@/lib/util';
import { Icon } from './icons';
import { useMember } from './Member';
import { Consent, KnownDetails, useKnown } from './Forms';

type Step = { id: string; title: string; text: string };

export function NewHereFlow({
  heading,
  highlight,
  steps,
  gatherings,
  consentText,
  success,
  buttonLabel,
  whatsapp,
  showForm,
}: {
  heading: string;
  highlight: string;
  steps: Step[];
  gatherings: Gathering[];
  consentText: string;
  success: string;
  buttonLabel: string;
  whatsapp: string;
  showForm: boolean;
}) {
  const { member, userId } = useMember();
  const k = useKnown();
  const [stage, setStage] = useState(0);
  const [pick, setPick] = useState<Gathering | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const started = useRef(Date.now());
  const panel = useRef<HTMLDivElement>(null);
  const [guest, setGuest] = useState<ReturnType<typeof loadGuest>>(null);

  useEffect(() => setGuest(loadGuest()), []);
  useEffect(() => {
    if (stage > 0) panel.current?.querySelector<HTMLElement>('input,button')?.focus({ preventScroll: true });
  }, [stage]);

  const first = member?.first_name || guest?.first_name || '';

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const get = (k: string) => String(fd.get(k) || '').trim();
    const details = { first_name: get('first_name'), surname: get('surname'), phone: get('phone'), residence: get('residence') };
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/forms', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          kind: 'visit',
          elapsed: Date.now() - started.current,
          data: {
            name: `${details.first_name} ${details.surname}`.trim(),
            phone: details.phone,
            gathering: pick?.name || 'Not sure yet',
            residence: details.residence,
            course: get('course'),
            email: get('email'),
            message: get('message'),
            consent: fd.get('consent') === 'on',
            company: get('company'),
          },
        }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || 'Something went wrong. Please try again.');
      saveGuest(details);
      // Also count them in "I will be there" for that gathering (quietly; the visit is already saved).
      const c = sb();
      if (c && pick) await c.rpc('rsvp', { p: { gathering_id: pick.id, kind: 'attending', ...details, consent: true } }).then(() => {}, () => {});
      setStage(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  }

  const wa = whatsapp;
  return (
    <div className="nh">
      <div className="nh-side">
        <h2 className="h2 split is-in">
          {heading} {highlight && <span className="hl">{highlight}</span>}
        </h2>
        <ol className="nh-steps">
          {steps.map((st, i) => (
            <li key={st.id} className={cx('nh-step', i === stage && 'is-current', i < stage && 'is-done')}>
              <span className="nh-num">{i < stage ? <Icon name="check" size={16} /> : i + 1}</span>
              <div>
                <h3>{st.title}</h3>
                {st.text && <p>{st.text}</p>}
              </div>
            </li>
          ))}
        </ol>
        {wa && (
          <a className="btn btn-soft" href={wa} target="_blank" rel="noopener noreferrer">
            <Icon name="whatsapp" size={18} />
            <span>Rather chat? WhatsApp us</span>
          </a>
        )}
      </div>

      {showForm && (
        <div className="nh-panel form-card" ref={panel} aria-live="polite">
          <div className="nh-progress" aria-hidden="true">
            <span style={{ width: `${((stage + 1) / 3) * 100}%` }} />
          </div>

          {stage === 0 && (
            <div className="nh-stage">
              <p className="eyebrow">Step 1 of 3</p>
              <h3 className="form-title">{first ? `Hi ${first}! Which gathering?` : 'Which gathering would you like to come to?'}</h3>
              <div className="nh-choices">
                {gatherings.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    className={cx('nh-choice', `accent-${g.accent}`, pick?.id === g.id && 'is-picked')}
                    onClick={() => {
                      setPick(g);
                      setStage(1);
                    }}
                  >
                    <small>
                      {DAYS[g.day]} · {formatTime(g.time)}
                    </small>
                    <b>{g.name}</b>
                    {g.venue && <span className="muted small">{g.venue}</span>}
                  </button>
                ))}
                <button
                  type="button"
                  className="nh-choice nh-choice-plain"
                  onClick={() => {
                    setPick(null);
                    setStage(1);
                  }}
                >
                  <b>I’m not sure yet</b>
                  <span className="muted small">Someone will help you choose</span>
                </button>
              </div>
            </div>
          )}

          {stage === 1 && (
            <form className="nh-stage form" onSubmit={submit}>
              <p className="eyebrow">Step 2 of 3</p>
              <h3 className="form-title">{pick ? `${pick.name}: who’s coming?` : 'Who’s coming?'}</h3>
              <div className="hp" aria-hidden="true">
                <label>
                  Leave this empty
                  <input type="text" name="company" tabIndex={-1} autoComplete="off" />
                </label>
              </div>
              <div className="form-grid">
                <KnownDetails
                  rows={[
                    { name: 'first_name', label: 'Name', value: k?.first_name || '', required: true },
                    { name: 'surname', label: 'Surname', value: k?.surname || '', required: true },
                    { name: 'phone', label: 'WhatsApp', value: k?.phone || '', required: true },
                    { name: 'residence', label: 'Residence', value: k?.residence || '' },
                    { name: 'course', label: 'Course & year', value: k?.course || '' },
                    { name: 'email', label: 'Email', value: k?.email || '' },
                  ]}
                >
                  <label className="field">
                    <span className="field-label">Name</span>
                    <input name="first_name" required maxLength={60} autoComplete="given-name" defaultValue={member?.first_name || guest?.first_name} />
                  </label>
                  <label className="field">
                    <span className="field-label">Surname</span>
                    <input name="surname" required maxLength={60} autoComplete="family-name" defaultValue={member?.surname || guest?.surname} />
                  </label>
                  <label className="field">
                    <span className="field-label">WhatsApp number</span>
                    <input name="phone" required maxLength={20} inputMode="tel" autoComplete="tel" placeholder="e.g. 071 234 5678" defaultValue={k?.phone || guest?.phone} />
                  </label>
                  <label className="field">
                    <span className="field-label">Residence (optional)</span>
                    <input name="residence" maxLength={80} defaultValue={member?.residence || guest?.residence} />
                  </label>
                  <label className="field">
                    <span className="field-label">Course & year (optional)</span>
                    <input name="course" maxLength={80} placeholder="e.g. BSc Agric, 1st year" defaultValue={k?.course} />
                  </label>
                  <label className="field">
                    <span className="field-label">Email (optional)</span>
                    <input name="email" type="email" maxLength={120} autoComplete="email" defaultValue={k?.email} />
                  </label>
                </KnownDetails>
                <label className="field field-wide">
                  <span className="field-label">Anything we should know? (optional)</span>
                  <textarea name="message" rows={2} maxLength={1000} />
                </label>
              </div>
              {k?.consented ? (
                <Consent text={consentText} />
              ) : (
                <label className="consent">
                  <input type="checkbox" name="consent" required />
                  <span>
                    {consentText} <Link href="/privacy">Privacy policy</Link>
                  </span>
                </label>
              )}
              <div className="form-foot nh-foot">
                <button type="button" className="btn btn-text" onClick={() => setStage(0)}>
                  ← Back
                </button>
                <button className="btn btn-gold" type="submit" disabled={busy}>
                  <span>{busy ? 'Saving…' : buttonLabel || 'Save me a seat'}</span>
                  <Icon name="arrow" size={18} />
                </button>
              </div>
              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}
            </form>
          )}

          {stage === 2 && (
            <div className="nh-stage nh-done">
              <span className="form-done-icon">
                <Icon name="check" size={28} />
              </span>
              <p className="eyebrow">All set</p>
              <h3 className="form-title">{pick ? `See you at ${pick.name}!` : 'We can’t wait to meet you!'}</h3>
              <p className="muted">{success}</p>
              <div className="nh-next">
                {pick && (
                  <a className="nh-next-item" href={`/api/ics?g=${encodeURIComponent(pick.id)}`}>
                    <Icon name="calendar" size={20} />
                    <span>
                      <b>Add it to your calendar</b>
                      <small>
                        {DAYS[pick.day]} {formatTime(pick.time)}
                      </small>
                    </span>
                  </a>
                )}
                {!userId && (
                  <Link className="nh-next-item" href="/account">
                    <Icon name="user" size={20} />
                    <span>
                      <b>Create your free account</b>
                      <small>Record attendance in one tap, save messages and more</small>
                    </span>
                  </Link>
                )}
                <Link className="nh-next-item" href="/ministries">
                  <Icon name="users" size={20} />
                  <span>
                    <b>Find a cell near your res</b>
                    <small>Small groups during the week</small>
                  </span>
                </Link>
              </div>
              <button
                type="button"
                className="btn btn-text"
                onClick={() => {
                  setPick(null);
                  setStage(0);
                }}
              >
                Bring a friend too
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
