// Where member email links land (confirm email, reset password). Turns the link into a signed-in session.

import type { EmailOtpType } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { MODE } from '@/lib/env';
import { supabaseForRequest } from '@/lib/supabase/server';
import { safeNext } from '@/lib/util';

const OTP_TYPES = new Set(['signup', 'invite', 'magiclink', 'recovery', 'email_change', 'email']);

export async function GET(req: Request) {
  const url = new URL(req.url);
  const next = safeNext(url.searchParams.get('next'), '/account');
  const code = url.searchParams.get('code');
  const tokenHash = url.searchParams.get('token_hash');
  const type = url.searchParams.get('type');

  if (MODE === 'supabase') {
    const sb = await supabaseForRequest();
    if (code) {
      const { error } = await sb.auth.exchangeCodeForSession(code);
      if (!error) return NextResponse.redirect(new URL(next, url.origin));
    } else if (tokenHash && type && OTP_TYPES.has(type)) {
      const { error } = await sb.auth.verifyOtp({ type: type as EmailOtpType, token_hash: tokenHash });
      if (!error) return NextResponse.redirect(new URL(next, url.origin));
    }
  }
  return NextResponse.redirect(new URL('/account?error=link', url.origin));
}
