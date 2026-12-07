import { NextResponse } from 'next/server';
import { addSubmission } from '@/lib/store/public';
import { allow, clientIp, sameOrigin } from '@/lib/ratelimit';
import type { Submission } from '@/lib/types';

// Which fields each form may send, and how long each may be.
const FIELDS: Record<Submission['kind'], Record<string, { max: number; required?: boolean }>> = {
  visit: {
    name: { max: 80, required: true },
    phone: { max: 20, required: true },
    gathering: { max: 80 },
    residence: { max: 80 },
    course: { max: 80 },
    email: { max: 120 },
    message: { max: 1000 },
  },
  prayer: {
    request: { max: 2000, required: true },
    name: { max: 80 },
    contact: { max: 120 },
  },
  contact: {
    name: { max: 80, required: true },
    contact: { max: 120, required: true },
    message: { max: 2000, required: true },
  },
};

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  if (!sameOrigin(req)) return bad('Request refused.', 403);
  if (!allow(`form:${clientIp(req)}`, 6, 10 * 60_000)) {
    return bad('That was a lot of messages in a short time. Please wait a few minutes and try again.', 429);
  }

  const body = (await req.json().catch(() => null)) as {
    kind?: string;
    data?: Record<string, unknown>;
    elapsed?: number;
  } | null;
  const kind = body?.kind as Submission['kind'];
  if (!body || !kind || !(kind in FIELDS) || !body.data || typeof body.data !== 'object') {
    return bad('Something went wrong. Please refresh the page and try again.');
  }
  const raw = body.data;

  // Bots fill the hidden field or submit instantly; quietly accept and drop.
  if (typeof raw.company === 'string' && raw.company.trim()) return NextResponse.json({ ok: true });
  if (typeof body.elapsed === 'number' && body.elapsed < 2500) return NextResponse.json({ ok: true });

  if (raw.consent !== true) return bad('Please tick the consent box so we may keep your details.');

  const clean: Record<string, string | boolean> = {};
  for (const [key, rule] of Object.entries(FIELDS[kind])) {
    const value = typeof raw[key] === 'string' ? (raw[key] as string).trim().slice(0, rule.max) : '';
    if (rule.required && !value) return bad('Please fill in the required fields.');
    if (value) clean[key] = value;
  }
  if (typeof clean.email === 'string' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean.email)) {
    return bad('That email address does not look right.');
  }
  if (kind === 'prayer') clean.private = raw.private === true;
  clean.consent = true;

  try {
    await addSubmission(kind, clean);
  } catch (err) {
    console.error('form submission failed', err);
    return bad('We could not send that just now. Please try again, or message us on WhatsApp.', 500);
  }
  return NextResponse.json({ ok: true });
}
