import { NextResponse } from 'next/server';
import { errorResponse, requireAdmin } from '@/lib/auth';
import { getVersion, listVersions, saveDraft } from '@/lib/store/admin';

export async function GET(req: Request) {
  const who = await requireAdmin(req);
  if (who instanceof NextResponse) return who;
  const id = new URL(req.url).searchParams.get('id');
  try {
    if (id) {
      const content = await getVersion(id);
      return content ? NextResponse.json({ content }) : NextResponse.json({ error: 'Version not found.' }, { status: 404 });
    }
    return NextResponse.json({ versions: await listVersions() });
  } catch (err) {
    return errorResponse(err);
  }
}

/** Copy an old version into the draft. Nothing goes live until it is published again. */
export async function POST(req: Request) {
  const who = await requireAdmin(req);
  if (who instanceof NextResponse) return who;
  const body = (await req.json().catch(() => ({}))) as { id?: string };
  if (!body.id) return NextResponse.json({ error: 'Which version?' }, { status: 400 });
  try {
    const content = await getVersion(body.id);
    if (!content) return NextResponse.json({ error: 'Version not found.' }, { status: 404 });
    const saved = await saveDraft(content, who.email, null, true);
    return NextResponse.json({ ...saved, content });
  } catch (err) {
    return errorResponse(err);
  }
}
