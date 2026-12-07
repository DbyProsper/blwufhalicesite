'use client';

import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { Gathering, Submission } from '@/lib/types';
import { cx } from '@/lib/util';
import { Icon } from './icons';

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

function Consent({ text }: { text: string }) {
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
  if (status.state === 'done') return <Done message={status.message} onAgain={reset} again="Add someone else" />;
  return (
    <form className="form" onSubmit={onSubmit} noValidate={false}>
      <Honeypot />
      <div className="form-grid">
        <Field label="Your name">
          <input name="name" required maxLength={80} autoComplete="name" />
        </Field>
        <Field label="WhatsApp number">
          <input name="phone" required maxLength={20} inputMode="tel" autoComplete="tel" placeholder="e.g. 071 234 5678" />
        </Field>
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
        <Field label="Residence (optional)">
          <input name="residence" maxLength={80} placeholder="Where do you stay?" />
        </Field>
        <Field label="Course & year (optional)">
          <input name="course" maxLength={80} placeholder="e.g. BSc Agric, 1st year" />
        </Field>
        <Field label="Email (optional)">
          <input name="email" type="email" maxLength={120} autoComplete="email" />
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
  if (status.state === 'done') return <Done message={status.message} onAgain={reset} again="Send another request" />;
  return (
    <form className="form" onSubmit={onSubmit}>
      <Honeypot />
      <div className="form-grid">
        <Field label="Your prayer request" wide>
          <textarea name="request" rows={4} required maxLength={2000} />
        </Field>
        <Field label="Name (optional)">
          <input name="name" maxLength={80} autoComplete="name" />
        </Field>
        <Field label="WhatsApp or email (optional)" hint="Only if you'd like someone to follow up.">
          <input name="contact" maxLength={120} />
        </Field>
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
  if (status.state === 'done') return <Done message={status.message} onAgain={reset} again="Send another message" />;
  return (
    <form className="form" onSubmit={onSubmit}>
      <Honeypot />
      <div className="form-grid">
        <Field label="Your name">
          <input name="name" required maxLength={80} autoComplete="name" />
        </Field>
        <Field label="WhatsApp or email">
          <input name="contact" required maxLength={120} />
        </Field>
        <Field label="Message" wide>
          <textarea name="message" rows={4} required maxLength={2000} />
        </Field>
      </div>
      <Consent text={consentText} />
      <Footer status={status} label="Send message" />
    </form>
  );
}
