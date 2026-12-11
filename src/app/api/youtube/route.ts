// Videos for the "Watch" section: latest, top, past livestreams, or a search. Lists come from the
// channels the admin listed; a search on the Pastor Chris or LoveWorld Singers tab also looks across
// the ministry's other channels, keeping only videos on that subject.

import { getPublishedContent } from '@/lib/store/public';
import { allow, clientIp } from '@/lib/ratelimit';
import { channelVideos, watchChannels, type YtMode } from '@/lib/youtube';
import type { YoutubeChannelBlock } from '@/lib/types';

const MODES: YtMode[] = ['latest', 'top', 'streams', 'search'];

export async function GET(req: Request) {
  const url = new URL(req.url);
  const blockId = url.searchParams.get('b') || '';
  const tab = Math.max(0, Number(url.searchParams.get('t')) || 0);
  const mode = (MODES.includes(url.searchParams.get('mode') as YtMode) ? url.searchParams.get('mode') : 'latest') as YtMode;
  const q = (url.searchParams.get('q') || '').slice(0, 80);
  const all = url.searchParams.get('all') === '1';

  if (mode === 'search' && !allow(`yt:${clientIp(req)}`, 30, 60_000)) {
    return Response.json({ error: 'Too many searches. Please wait a minute.' }, { status: 429 });
  }

  const content = await getPublishedContent();
  const block = content.pages
    .flatMap((p) => p.blocks)
    .find((b): b is YoutubeChannelBlock => b.type === 'youtubeChannel' && b.id === blockId);
  if (!block) return Response.json({ error: 'Not found' }, { status: 404 });

  const channels = watchChannels(block.channels, block.channel || content.settings.links.youtubeChannel);
  const picked = all ? channels : [channels[Math.min(tab, channels.length - 1)]];
  const lists = await Promise.all(picked.map((c) => channelVideos(c.channel, mode, q, c.name).then((v) => v.map((x) => ({ ...x, channel: c.name })))));

  // Several channels: interleave so each one shows near the top.
  const merged: (typeof lists)[number] = [];
  for (let i = 0; merged.length < 60 && lists.some((l) => l[i]); i++) for (const l of lists) if (l[i]) merged.push(l[i]);
  const videos = mode === 'top' && all ? merged.sort((a, b) => (b.views || 0) - (a.views || 0)) : merged;

  return Response.json(
    { videos: videos.slice(0, 30) },
    { headers: { 'cache-control': mode === 'search' ? 'public, max-age=0, s-maxage=600' : 'public, max-age=0, s-maxage=1800, stale-while-revalidate=3600' } },
  );
}
