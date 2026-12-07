// Signed session cookie for LOCAL mode only (Supabase mode uses Supabase Auth).
// Uses Web Crypto so it works in route handlers and proxy alike.

export const LOCAL_COOKIE = 'blw_admin';

const enc = new TextEncoder();

function b64url(bytes: Uint8Array) {
  let s = '';
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64url(s: string) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function secret() {
  return process.env.SESSION_SECRET || `blw-local:${process.env.ADMIN_PASSWORD || ''}`;
}

async function key() {
  return crypto.subtle.importKey('raw', enc.encode(secret()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function signSession(days = 7) {
  const payload = b64url(enc.encode(JSON.stringify({ sub: 'admin', exp: Date.now() + days * 864e5 })));
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await key(), enc.encode(payload)));
  return `${payload}.${b64url(sig)}`;
}

export async function verifySession(token: string | undefined | null) {
  if (!token || !process.env.ADMIN_PASSWORD) return false;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return false;
  try {
    const ok = await crypto.subtle.verify('HMAC', await key(), fromB64url(sig), enc.encode(payload));
    if (!ok) return false;
    const data = JSON.parse(new TextDecoder().decode(fromB64url(payload)));
    return typeof data.exp === 'number' && data.exp > Date.now();
  } catch {
    return false;
  }
}

/** Constant-time comparison of the typed password with ADMIN_PASSWORD. */
export async function checkPassword(input: string) {
  const expected = process.env.ADMIN_PASSWORD || '';
  if (!expected) return false;
  const a = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(input)));
  const b = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(expected)));
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
