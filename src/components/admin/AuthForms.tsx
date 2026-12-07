'use client';

// Sign-in, account creation, password reset and the "not an admin yet" screen.

import { useState, type FormEvent, type ReactNode } from 'react';
import { supabaseBrowser } from '@/lib/supabase/browser';
import { cx } from '@/lib/util';

function Shell({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <main className="a-auth">
      <div className="a-auth-card">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/blw-campus-crest.jpg" alt="" className="a-auth-crest" />
        <h1 className="a-h1">{title}</h1>
        {intro && <p className="a-intro">{intro}</p>}
        {children}
      </div>
      <a href="/" className="a-auth-back">
        ← Back to the website
      </a>
    </main>
  );
}

const LINK_ERRORS: Record<string, string> = {
  link: 'That email link has expired or was already used. Please try again.',
};

type Tab = 'signin' | 'signup' | 'forgot';

export function LoginForm({
  mode,
  next,
  url,
  anonKey,
  error: initialError,
  hasPassword,
}: {
  mode: 'local' | 'supabase';
  next: string;
  url: string;
  anonKey: string;
  error?: string;
  hasPassword: boolean;
}) {
  const [tab, setTab] = useState<Tab>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError ? LINK_ERRORS[initialError] || 'Something went wrong. Please try again.' : '');
  const [message, setMessage] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (mode === 'local') {
        const res = await fetch('/api/admin/session', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ password }),
        });
        const out = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(out.error || 'Could not sign in.');
        window.location.assign(next);
        return;
      }
      const sb = supabaseBrowser(url, anonKey);
      const origin = window.location.origin;
      if (tab === 'signin') {
        const { error: err } = await sb.auth.signInWithPassword({ email, password });
        if (err) {
          throw new Error(
            /confirm/i.test(err.message)
              ? 'Please confirm your email first. Check your inbox for the link.'
              : /invalid/i.test(err.message)
                ? 'That email and password do not match.'
                : err.message,
          );
        }
        window.location.assign(next);
        return;
      }
      if (tab === 'signup') {
        if (password.length < 8) throw new Error('Use at least 8 characters for your password.');
        const { error: err } = await sb.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: `${origin}/admin/auth/callback?next=/admin` },
        });
        if (err) throw new Error(err.message);
        setMessage('Check your inbox and click the link to confirm your email. You can edit the site once an existing admin has added your email under Team.');
        setPassword('');
        return;
      }
      const { error: err } = await sb.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/admin/auth/callback?next=/admin/reset` });
      if (err) throw new Error(err.message);
      setMessage('If that email has an account, a link to choose a new password is on its way.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  }

  if (mode === 'local') {
    return (
      <Shell title="Website admin" intro="Enter the admin password to edit the website.">
        {!hasPassword && <p className="a-error">The server has no ADMIN_PASSWORD set yet, so nobody can sign in. See the README.</p>}
        <form onSubmit={submit} className="a-auth-form">
          <label className="a-label" htmlFor="pw">
            Password
          </label>
          <input id="pw" className="a-input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required autoFocus />
          {error && <p className="a-error">{error}</p>}
          <button className="a-btn a-btn-primary a-btn-block" disabled={busy || !password}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </Shell>
    );
  }

  const titles: Record<Tab, string> = { signin: 'Sign in', signup: 'Create account', forgot: 'Forgot password' };
  return (
    <Shell title="Website admin" intro="For the media team and leaders who keep the website up to date.">
      <div className="a-tabs a-auth-tabs" role="tablist">
        {(Object.keys(titles) as Tab[]).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            className={cx('a-tab', tab === t && 'is-active')}
            onClick={() => {
              setTab(t);
              setError('');
              setMessage('');
            }}
          >
            {titles[t]}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="a-auth-form">
        <label className="a-label" htmlFor="email">
          Email
        </label>
        <input id="email" className="a-input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        {tab !== 'forgot' && (
          <>
            <label className="a-label" htmlFor="pw">
              Password
            </label>
            <input
              id="pw"
              className="a-input"
              type="password"
              autoComplete={tab === 'signup' ? 'new-password' : 'current-password'}
              minLength={tab === 'signup' ? 8 : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </>
        )}
        {error && <p className="a-error">{error}</p>}
        {message && <p className="a-status-msg">{message}</p>}
        <button className="a-btn a-btn-primary a-btn-block" disabled={busy}>
          {busy ? 'Please wait…' : tab === 'signin' ? 'Sign in' : tab === 'signup' ? 'Create account' : 'Send reset link'}
        </button>
      </form>
    </Shell>
  );
}

export function ResetForm({ url, anonKey }: { url: string; anonKey: string }) {
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (password.length < 8) return setError('Use at least 8 characters.');
    if (password !== again) return setError('The two passwords are different.');
    setBusy(true);
    const { error: err } = await supabaseBrowser(url, anonKey).auth.updateUser({ password });
    setBusy(false);
    if (err) return setError(err.message);
    window.location.assign('/admin');
  }

  return (
    <Shell title="Choose a new password">
      <form onSubmit={submit} className="a-auth-form">
        <label className="a-label" htmlFor="pw">
          New password
        </label>
        <input id="pw" className="a-input" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required autoFocus />
        <label className="a-label" htmlFor="pw2">
          Type it again
        </label>
        <input id="pw2" className="a-input" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} required />
        {error && <p className="a-error">{error}</p>}
        <button className="a-btn a-btn-primary a-btn-block" disabled={busy}>
          {busy ? 'Saving…' : 'Save new password'}
        </button>
      </form>
    </Shell>
  );
}

export function NotAdmin({ email, url, anonKey }: { email: string; url: string; anonKey: string }) {
  return (
    <Shell
      title="Almost there"
      intro={
        <>
          You are signed in as <b>{email}</b>, but this email is not on the admin list yet. Ask an existing admin to add it under <b>Team</b>, then
          refresh this page.
        </>
      }
    >
      <div className="a-row a-row-center">
        <button className="a-btn a-btn-default" onClick={() => window.location.reload()}>
          Refresh
        </button>
        <button
          className="a-btn a-btn-ghost"
          onClick={async () => {
            await supabaseBrowser(url, anonKey).auth.signOut();
            window.location.assign('/admin/login');
          }}
        >
          Sign out
        </button>
      </div>
    </Shell>
  );
}
