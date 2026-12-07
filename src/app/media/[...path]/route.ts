// Serves photos uploaded in LOCAL mode. (In Supabase mode photos come straight from Supabase Storage.)

import { MODE } from '@/lib/env';
import { local } from '@/lib/store/local';

const TYPES: Record<string, string> = {
  webp: 'image/webp',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  avif: 'image/avif',
};

export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  if (MODE !== 'local') return new Response('Not found', { status: 404 });
  const { path } = await params;
  const name = path.join('/');
  const type = TYPES[name.split('.').pop()?.toLowerCase() || ''];
  if (!type) return new Response('Not found', { status: 404 });
  const bytes = await local.readMedia(name);
  if (!bytes) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(bytes), {
    headers: {
      'content-type': type,
      'cache-control': 'public, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
    },
  });
}
