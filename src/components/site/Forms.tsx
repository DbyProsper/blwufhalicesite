'use client';

import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { Gathering, Submission } from '@/lib/types';
import { cx } from '@/lib/util';
import { Icon } from './icons';
import { useMember } from './Member';

type Status = { state: 'idle' | 'sending' | 'done' | 'error'; message?: string };

function useSubmit(kind: Submission['kind'], success: string) {
  const [status, setStatus] = useState<Status>({ state: 'idle' });
  const started = useRef(Date.now());

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const data: Record<string, string | boolean> = {};
    fd.forEach((v, k) => {
      if (typeof v === 'string') data[k] = v.trim();
    });
    form.querySelectorAll<HTMLInputElement>('input[type=checkbox]').forEach((c) => (data[c.name] = c.checked));
    // Signed-in people agreed when they made their account: the form carries that as a hidden field.
    if (data.consent === 'on') data.consent = true;
    setStatus({ state: 'sending' });
    try {
      const res = await fetch('/api/forms', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ kind, data, elapsed: Date.now() - started.current }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || 'Something went wrong. Please try again.');
      form.reset();
      setStatus({ state: 'done', message: success });
    } catch (err) {
      setStatus({ state: 'error', message: err instanceof Error ? err.message : 'Something went wrong.' });
    }
  }
  return { status, onSubmit, reset: () => setStatus({ state: 'idle' }) };
}

function Field({ label, children, hint, wide }: { label: string; children: ReactNode; hint?: string; wide?: boolean }) {
  return (
    <label className={cx('field', wide && 'field-wide')}>
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

/** What we already know about a signed-in member, in the shape the forms use. */
export function useKnown() {
  const { member, email } = useMember();
  if (!member) return null;
  const name = [member.first_name, member.surname].filter(Boolean).join(' ');
  const phone = member.whatsapp || member.phone || '';
  const mail = member.personal_email || member.student_email || email || '';
  return {
    first_name: member.first_name,
    surname: member.surname,
    name,
    phone,
    email: mail,
    contact: phone || mail,
    residence: member.residence || '',
    course: [member.degree, member.year_level].filter(Boolean).join(', '),
    consented: !!member.consent_at,
  };
}

type Row = { name: string; label: string; value: string; required?: boolean };

/**
 * For signed-in members: show the details we already have to review, sent as hidden fields,
 * with a button to change them for this form. Everyone else gets the normal fields.
 */
export function KnownDetails({ rows, children }: { rows: Row[]; children: ReactNode }) {
  const known = useKnown();
  const [edit, setEdit] = useState(false);
  const missing = rows.some((r) => r.required && !r.value);
  if (!known || edit || missing) return <>{children}</>;
  const shown = rows.filter((r) => r.value);
  return (
    <div className="known field-wide">
      <div className="known-head">
        <span className="known-title">
          <Icon name="user" size={16} /> Sending with your profile details
        </span>
        <button type="button" className="btn btn-text btn-sm" onClick={() => setEdit(true)}>
          Change for this form
        </button>
      </div>
      <dl className="known-list">
        {shown.map((r) => (
          <div key={r.name}>
            <dt>{r.label}</dt>
            <dd>{r.value}</dd>
          </div>
        ))}
      </dl>
      {rows.map((r) => (
        <input key={r.name} type="hidden" name={r.name} value={r.value} />
      ))}
    </div>
  );
}
function Honeypot() {
  return (
    <div className="hp" aria-hidden="true">
      <label>
        Leave this empty
        <input type="text" name="company" tabIndex={-1} autoComplete="off" />
      </label>
    </div>
  );
}

export function Consent({ text }: { text: string }) {
  const known = useKnown();
  if (known?.consented)
    return (
      <p className="consent consent-given small muted">
        <input type="hidden" name="consent" value="on" />
        <Icon name="check" size={15} /> You agreed to how we keep your details when you made your account.
      </p>
    );
  return (
    <label className="consent">
      <input type="checkbox" name="consent" required />
      <span>{text}</span>
    </label>
  );
}

function Done({ message, onAgain, again }: { message?: string; onAgain: () => void; again: string }) {
  return (
    <div className="form-done" role="status">
      <span className="form-done-icon">
        <Icon name="check" size={26} />
      </span>
      <p>{message}</p>
      <button type="button" className="btn btn-text" onClick={onAgain}>
        {again}
      </button>
    </div>
  );
}

function Footer({ status, label }: { status: Status; label: string }) {
  return (
    <div className="form-foot">
      <button className="btn btn-gold" type="submit" disabled={status.state === 'sending'}>
        <span>{status.state === 'sending' ? 'Sending…' : label}</span>
        <Icon name="arrow" size={18} />
      </button>
      {status.state === 'error' && (
        <p className="form-error" role="alert">
          {status.message}
        </p>
      )}
    </div>
  );
}

export function VisitForm({
  gatherings,
  consentText,
  success,
  buttonLabel,
}: {
  gatherings: Gathering[];
  consentText: string;
  success: string;
  buttonLabel: string;
}) {
  const { status, onSubmit, reset } = useSubmit('visit', success);
  const k = useKnown();
  if (status.state === 'done') return <Done message={status.message} onAgain={reset} again="Add someone else" />;
  return (
    <form className="form" onSubmit={onSubmit} noValidate={false}>
      <Honeypot />
      <div className="form-grid">
        <KnownDetails
          rows={[
            { name: 'name', label: 'Name', value: k?.name || '', required: true },
            { name: 'phone', label: 'WhatsApp', value: k?.phone || '', required: true },
            { name: 'residence', label: 'Residence', value: k?.residence || '' },
            { name: 'course', label: 'Course & year', value: k?.course || '' },
            { name: 'email', label: 'Email', value: k?.email || '' },
          ]}
        >
          <Field label="Your name">
            <input name="name" required maxLength={80} autoComplete="name" defaultValue={k?.name} />
          </Field>
          <Field label="WhatsApp number">
            <input name="phone" required maxLength={20} inputMode="tel" autoComplete="tel" placeholder="e.g. 071 234 5678" defaultValue={k?.phone} />
          </Field>
          <Field label="Residence (optional)">
            <input name="residence" maxLength={80} placeholder="Where do you stay?" defaultValue={k?.residence} />
          </Field>
          <Field label="Course & year (optional)">
            <input name="course" maxLength={80} placeholder="e.g. BSc Agric, 1st year" defaultValue={k?.course} />
          </Field>
          <Field label="Email (optional)">
            <input name="email" type="email" maxLength={120} autoComplete="email" defaultValue={k?.email} />
          </Field>
        </KnownDetails>
        <Field label="Which gathering?">
          <select name="gathering" defaultValue="">
            <option value="">Not sure yet</option>
            {gatherings.map((g) => (
              <option key={g.id} value={g.name}>
                {g.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Anything we should know? (optional)" wide>
          <textarea name="message" rows={3} maxLength={1000} />
        </Field>
      </div>
      <Consent text={consentText} />
      <Footer status={status} label={buttonLabel || 'Save me a seat'} />
    </form>
  );
}

export function PrayerForm({ consentText, success, buttonLabel }: { consentText: string; success: string; buttonLabel: string }) {
  const { status, onSubmit, reset } = useSubmit('prayer', success);
  const k = useKnown();
  if (status.state === 'done') return <Done message={status.message} onAgain={reset} again="Send another request" />;
  return (
    <form className="form" onSubmit={onSubmit}>
      <Honeypot />
      <div className="form-grid">
        <Field label="Your prayer request" wide>
          <textarea name="request" rows={4} required maxLength={2000} />
        </Field>
        <KnownDetails
          rows={[
            { name: 'name', label: 'Name', value: k?.name || '' },
            { name: 'contact', label: 'Follow up on', value: k?.contact || '' },
          ]}
        >
          <Field label="Name (optional)">
            <input name="name" maxLength={80} autoComplete="name" defaultValue={k?.name} />
          </Field>
          <Field label="WhatsApp or email (optional)" hint="Only if you'd like someone to follow up.">
            <input name="contact" maxLength={120} defaultValue={k?.contact} />
          </Field>
        </KnownDetails>
      </div>
      <label className="consent">
        <input type="checkbox" name="private" />
        <span>Keep this between me and the pastor only.</span>
      </label>
      <Consent text={consentText} />
      <Footer status={status} label={buttonLabel || 'Send prayer request'} />
    </form>
  );
}

export function ContactForm({ consentText, success }: { consentText: string; success: string }) {
  const { status, onSubmit, reset } = useSubmit('contact', success);
  const k = useKnown();
  if (status.state === 'done') return <Done message={status.message} onAgain={reset} again="Send another message" />;
  return (
    <form className="form" onSubmit={onSubmit}>
      <Honeypot />
      <div className="form-grid">
        <KnownDetails
          rows={[
            { name: 'name', label: 'Name', value: k?.name || '', required: true },
            { name: 'contact', label: 'Reply to', value: k?.contact || '', required: true },
          ]}
        >
          <Field label="Your name">
            <input name="name" required maxLength={80} autoComplete="name" defaultValue={k?.name} />
          </Field>
          <Field label="WhatsApp or email">
            <input name="contact" required maxLength={120} defaultValue={k?.contact} />
          </Field>
        </KnownDetails>
        <Field label="Message" wide>
          <textarea name="message" rows={4} required maxLength={2000} />
        </Field>
      </div>
      <Consent text={consentText} />
      <Footer status={status} label="Send message" />
    </form>
  );
}
