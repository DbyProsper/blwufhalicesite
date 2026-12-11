// Videos for a department tutorial that links to a YouTube search: they play inside the site.
// Only the searches admins put on resources are answered, so this is not an open YouTube search.

import { getPublishedContent } from '@/lib/store/public';
import { allow, clientIp } from '@/lib/ratelimit';
import { searchVideos, youtubeSearchQuery } from '@/lib/youtube';

export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get('q') || '').trim().slice(0, 80);
  if (!q) return Response.json({ error: 'Nothing to search for.' }, { status: 400 });
  if (!allow(`yts:${clientIp(req)}`, 30, 60_000)) {
    return Response.json({ error: 'Too many requests. Please wait a minute.' }, { status: 429 });
  }
  const content = await getPublishedContent();
  const known = content.resources.some((r) => youtubeSearchQuery(r.url).toLowerCase() === q.toLowerCase());
  if (!known) return Response.json({ error: 'Not found' }, { status: 404 });
  const videos = await searchVideos(q);
  return Response.json({ videos }, { headers: { 'cache-control': 'public, max-age=0, s-maxage=86400, stale-while-revalidate=86400' } });
}
