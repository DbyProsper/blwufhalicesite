import { revalidatePath, revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';
import { errorResponse, requireAdmin } from '@/lib/auth';
import { publishDraft } from '@/lib/store/admin';
import { SITE_TAG } from '@/lib/store/public';

export async function POST(req: Request) {
  const who = await requireAdmin(req);
  if (who instanceof NextResponse) return who;
  const body = (await req.json().catch(() => ({}))) as { note?: string };
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 200) || null : null;
  try {
    const published_at = await publishDraft(note, who.email);
    // Visitors get the new version straight away.
    revalidateTag(SITE_TAG, { expire: 0 });
    revalidatePath('/', 'layout');
    return NextResponse.json({ ok: true, published_at });
  } catch (err) {
    return errorResponse(err);
  }
}
