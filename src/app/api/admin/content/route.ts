import { NextResponse } from 'next/server';
import { errorResponse, requireAdmin } from '@/lib/auth';
import { getDraftInfo, saveDraft } from '@/lib/store/admin';
import type { SiteContent } from '@/lib/types';

export async function GET(req: Request) {
  const who = await requireAdmin(req);
  if (who instanceof NextResponse) return who;
  try {
    return NextResponse.json(await getDraftInfo());
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PUT(req: Request) {
  const who = await requireAdmin(req);
  if (who instanceof NextResponse) return who;
  const body = (await req.json().catch(() => null)) as { content?: SiteContent; base?: string | null; force?: boolean } | null;
  if (!body?.content || typeof body.content !== 'object' || !Array.isArray(body.content.pages)) {
    return NextResponse.json({ error: 'Nothing to save.' }, { status: 400 });
  }
  if (JSON.stringify(body.content).length > 2_000_000) {
    return NextResponse.json({ error: 'The site content is too large to save.' }, { status: 413 });
  }
  try {
    const result = await saveDraft(body.content, who.email, body.base ?? null, !!body.force);
    return NextResponse.json(result, { status: result.ok ? 200 : 409 });
  } catch (err) {
    return errorResponse(err);
  }
}
