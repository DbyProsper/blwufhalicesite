// LOCAL mode sign-in with ADMIN_PASSWORD. (Supabase mode signs in from the browser with Supabase Auth.)

import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getAdmin } from '@/lib/auth';
import { MODE } from '@/lib/env';
import { allow, clientIp, sameOrigin } from '@/lib/ratelimit';
import { LOCAL_COOKIE, checkPassword, signSession } from '@/lib/session';

export async function GET() {
  const check = await getAdmin();
  return NextResponse.json({ mode: MODE, ...check });
}

export async function POST(req: Request) {
  if (MODE !== 'local') return NextResponse.json({ error: 'Sign in with your email instead.' }, { status: 400 });
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Request refused.' }, { status: 403 });
  if (!process.env.ADMIN_PASSWORD) {
    return NextResponse.json({ error: 'ADMIN_PASSWORD is not set on the server.' }, { status: 500 });
  }
  if (!allow(`login:${clientIp(req)}`, 8, 15 * 60_000)) {
    return NextResponse.json({ error: 'Too many attempts. Wait 15 minutes and try again.' }, { status: 429 });
  }
  const body = (await req.json().catch(() => ({}))) as { password?: string };
  if (!(await checkPassword(String(body.password || '')))) {
    return NextResponse.json({ error: 'That password is not right.' }, { status: 401 });
  }
  const store = await cookies();
  store.set(LOCAL_COOKIE, await signSession(7), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 7 * 86400,
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Request refused.' }, { status: 403 });
  const store = await cookies();
  store.delete(LOCAL_COOKIE);
  return NextResponse.json({ ok: true });
}
