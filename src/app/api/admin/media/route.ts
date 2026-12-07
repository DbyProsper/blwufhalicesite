import { NextResponse } from 'next/server';
import { errorResponse, requireAdmin } from '@/lib/auth';
import { deleteMedia, listMedia, uploadMedia } from '@/lib/store/admin';
import { slugify } from '@/lib/util';

const EXT: Record<string, string> = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/avif': 'avif',
};
const MAX = 10 * 1024 * 1024;

/** Checks the first bytes, so a renamed file can't pretend to be a photo. */
function looksLike(type: string, b: Uint8Array) {
  const s = (o: number, str: string) => [...str].every((c, i) => b[o + i] === c.charCodeAt(0));
  switch (type) {
    case 'image/jpeg':
      return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case 'image/png':
      return b[0] === 0x89 && s(1, 'PNG');
    case 'image/gif':
      return s(0, 'GIF8');
    case 'image/webp':
      return s(0, 'RIFF') && s(8, 'WEBP');
    case 'image/avif':
      return s(4, 'ftyp');
    default:
      return false;
  }
}

export async function GET(req: Request) {
  const who = await requireAdmin(req);
  if (who instanceof NextResponse) return who;
  try {
    return NextResponse.json({ media: await listMedia() });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: Request) {
  const who = await requireAdmin(req);
  if (who instanceof NextResponse) return who;
  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) return NextResponse.json({ error: 'No file received.' }, { status: 400 });
  const ext = EXT[file.type];
  if (!ext) return NextResponse.json({ error: 'Please upload a photo (JPG, PNG, WebP, GIF or AVIF).' }, { status: 415 });
  if (file.size > MAX) return NextResponse.json({ error: 'That photo is over 10 MB.' }, { status: 413 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!looksLike(file.type, bytes)) return NextResponse.json({ error: 'That file is not a valid image.' }, { status: 415 });
  const base = slugify(file.name.replace(/\.[^.]+$/, '')).slice(0, 40) || 'photo';
  const name = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}-${base}.${ext}`;
  try {
    return NextResponse.json({ item: await uploadMedia(name, bytes, file.type) });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(req: Request) {
  const who = await requireAdmin(req);
  if (who instanceof NextResponse) return who;
  const path = new URL(req.url).searchParams.get('path') || '';
  if (!/^[\w.-]+$/.test(path)) return NextResponse.json({ error: 'Bad file name.' }, { status: 400 });
  try {
    await deleteMedia(path);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
