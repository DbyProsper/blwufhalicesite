import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { MODE } from './env';
import { LOCAL_COOKIE, verifySession } from './session';
import { supabaseForRequest } from './supabase/server';

export type AdminCheck =
  | { ok: true; email: string }
  | { ok: false; reason: 'signed-out' | 'not-admin'; email?: string };

export async function getAdmin(): Promise<AdminCheck> {
  if (MODE === 'local') {
    const store = await cookies();
    const ok = await verifySession(store.get(LOCAL_COOKIE)?.value);
    return ok ? { ok: true, email: 'admin' } : { ok: false, reason: 'signed-out' };
  }
  const sb = await supabaseForRequest();
  const { data } = await sb.auth.getClaims();
  const email = (data?.claims as { email?: string } | undefined)?.email;
  if (!email) return { ok: false, reason: 'signed-out' };
  // Row-level security only shows the admins table to admins, so any row back means "yes".
  const { data: rows } = await sb.from('admins').select('email').limit(1);
  return rows && rows.length > 0 ? { ok: true, email } : { ok: false, reason: 'not-admin', email };
}

/** For admin API routes: the admin's email, or a ready-made error response. */
export async function requireAdmin(req: Request): Promise<{ email: string } | NextResponse> {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const origin = req.headers.get('origin');
    const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
    if (origin && host && new URL(origin).host !== host) {
      return NextResponse.json({ error: 'Cross-site request refused.' }, { status: 403 });
    }
  }
  const check = await getAdmin();
  if (!check.ok) {
    return NextResponse.json(
      { error: check.reason === 'not-admin' ? 'This account is not an admin.' : 'Please sign in again.' },
      { status: check.reason === 'not-admin' ? 403 : 401 },
    );
  }
  return { email: check.email };
}

export function errorResponse(err: unknown, status = 500) {
  const message = err instanceof Error ? err.message : 'Something went wrong.';
  return NextResponse.json({ error: message }, { status });
}
