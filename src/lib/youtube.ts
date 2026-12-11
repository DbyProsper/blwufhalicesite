// Videos from the YouTube channels the site lists (Pastor Chris, LoveWorld Singers, …).
// Searches stay inside those channels. With YOUTUBE_API_KEY set it uses YouTube's official
// Data API; without it, the channel's public pages and its RSS feed.

export type YtVideo = { id: string; title: string; published: string; when?: string; views?: number; live?: boolean };
export type YtMode = 'latest' | 'top' | 'streams' | 'search';
export type YtChannel = { name: string; channel: string };

export const LOVEWORLD_SINGERS = 'UCxBPQlR1pCiIPfD579J-WqQ';

const HEADERS = {
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36',
  'accept-language': 'en-US,en;q=0.9',
};

const decode = (s: string) =>
  s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

/** "Pastor Chris | @WatchPastorChris" lines → channels. The first line is the main channel. */
export function parseChannels(lines: string | undefined, main: string): YtChannel[] {
  const out: YtChannel[] = [];
  for (const line of (lines || '').split('\n')) {
    const [a, b] = line.split('|').map((s) => s.trim());
    if (b) out.push({ name: a, channel: b });
    else if (a) out.push({ name: a, channel: a });
  }
  if (!out.length && main) out.push({ name: 'Pastor Chris', channel: main });
  if (!out.length) out.push({ name: 'Pastor Chris', channel: 'UCOGnLDJABiBR8RDNbXbRqgA' });
  return out.slice(0, 8);
}

/** The tabs of a Watch section. Older sections list one channel; they also get the LoveWorld Singers tab. */
export function watchChannels(lines: string | undefined, main: string): YtChannel[] {
  const listed = parseChannels(lines, main);
  return lines?.trim() ? listed : [...listed, { name: 'LoveWorld Singers', channel: LOVEWORLD_SINGERS }];
}

export async function channelId(channel: string): Promise<string> {
  const c = channel.trim();
  if (/^UC[\w-]{22}$/.test(c)) return c;
  const fromUrl = c.match(/channel\/(UC[\w-]{22})/)?.[1];
  if (fromUrl) return fromUrl;
  const handle = c.replace(/^https?:\/\/(www\.)?youtube\.com\//, '').replace(/^@?/, '@').split(/[/?]/)[0];
  try {
    const res = await fetch(`https://www.youtube.com/${encodeURIComponent(handle)}`, { headers: HEADERS, next: { revalidate: 86400 } });
    const html = await res.text();
    return html.match(/"externalId":"(UC[\w-]{22})"/)?.[1] || '';
  } catch {
    return '';
  }
}

async function rss(id: string): Promise<YtVideo[]> {
  try {
    const res = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`, { headers: HEADERS, next: { revalidate: 1800 } });
    if (!res.ok) return [];
    const xml = await res.text();
    return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)]
      .map((m) => ({
        id: m[1].match(/<yt:videoId>([^<]+)</)?.[1] || '',
        title: decode(m[1].match(/<title>([^<]*)</)?.[1] || ''),
        published: m[1].match(/<published>([^<]+)</)?.[1] || '',
        views: Number(m[1].match(/<media:statistics views="(\d+)"/)?.[1] || 0) || undefined,
      }))
      .filter((v) => v.id);
  } catch {
    return [];
  }
}

/** "1.2M views", "39,195 views", "12K watching" → a number. */
function viewsOf(text: string): number | undefined {
  const m = text.replace(/,/g, '').match(/([\d.]+)\s*(K|M|B|thousand|million|billion)?\s*(views|view|watching)/i);
  if (!m) return undefined;
  const unit = (m[2] || '').toLowerCase();
  const mult = unit === 'k' || unit === 'thousand' ? 1e3 : unit === 'm' || unit === 'million' ? 1e6 : unit === 'b' || unit === 'billion' ? 1e9 : 1;
  const n = Number(m[1]) * mult;
  return Math.round(n);
}

/** Videos on a public channel page (uploads, livestreams or search results). */
function fromPage(html: string): YtVideo[] {
  const raw = html.match(/var ytInitialData = (\{.*?\});<\/script>/s)?.[1];
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  const out: YtVideo[] = [];
  const seen = new Set<string>();
  const add = (v: YtVideo) => {
    if (!v.id || seen.has(v.id) || !v.title) return;
    seen.add(v.id);
    out.push(v);
  };
  (function walk(n: unknown) {
    if (!n || typeof n !== 'object') return;
    const o = n as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    if (o.videoRenderer || o.gridVideoRenderer) {
      const v = o.videoRenderer || o.gridVideoRenderer;
      const viewText = v.viewCountText?.simpleText || (v.viewCountText?.runs || []).map((r: { text: string }) => r.text).join('') || '';
      add({
        id: v.videoId,
        title: v.title?.runs?.[0]?.text || v.title?.simpleText || '',
        published: '',
        when: v.publishedTimeText?.simpleText || '',
        views: viewsOf(viewText),
        live: !!JSON.stringify(v.badges || '').includes('LIVE'),
      });
      return;
    }
    if (o.lockupViewModel?.contentId) {
      const l = o.lockupViewModel;
      const meta = l.metadata?.lockupMetadataViewModel;
      const parts: string[] = [];
      for (const row of meta?.metadata?.contentMetadataViewModel?.metadataRows || [])
        for (const p of row.metadataParts || []) {
          if (p.text?.content) parts.push(p.text.content);
          if (p.accessibilityLabel) parts.push(p.accessibilityLabel);
        }
      if (l.contentType && !String(l.contentType).includes('VIDEO')) return;
      add({
        id: l.contentId,
        title: meta?.title?.content || '',
        published: '',
        when: parts.find((p) => /ago|Streamed|Premiered/i.test(p)) || '',
        views: viewsOf(parts.find((p) => /view|watching/i.test(p)) || ''),
        live: parts.some((p) => /watching/i.test(p)),
      });
      return;
    }
    if (o.richItemRenderer?.content?.videoRenderer) {
      walk(o.richItemRenderer.content);
      return;
    }
    for (const k in o) walk(o[k]);
  })(data);
  return out;
}

async function page(id: string, path: string, revalidate: number): Promise<YtVideo[]> {
  try {
    const res = await fetch(`https://www.youtube.com/channel/${id}/${path}`, { headers: HEADERS, next: { revalidate } });
    if (!res.ok) return [];
    return fromPage(await res.text());
  } catch {
    return [];
  }
}

/* ---------- with the official Data API ---------- */

async function api(id: string, mode: YtMode, q: string, key: string): Promise<YtVideo[] | null> {
  const p = new URLSearchParams({ part: 'snippet', channelId: id, type: 'video', maxResults: '24', key });
  if (mode === 'top') p.set('order', 'viewCount');
  else if (mode === 'streams') {
    p.set('eventType', 'completed');
    p.set('order', 'date');
  } else if (mode === 'search') p.set('q', q);
  else p.set('order', 'date');
  try {
    const res = await fetch(`https://www.googleapis.com/youtube/v3/search?${p}`, { next: { revalidate: mode === 'search' ? 600 : 1800 } });
    if (!res.ok) return null;
    const j = (await res.json()) as { items?: { id?: { videoId?: string }; snippet?: { title?: string; publishedAt?: string; liveBroadcastContent?: string } }[] };
    return (j.items || [])
      .map((it) => ({
        id: it.id?.videoId || '',
        title: decode(it.snippet?.title || ''),
        published: it.snippet?.publishedAt || '',
        live: it.snippet?.liveBroadcastContent === 'live',
      }))
      .filter((v) => v.id);
  } catch {
    return null;
  }
}

export { youtubeSearchQuery } from './util';

/** All of YouTube searched for these words: used only for the tutorial links admins added. */
export async function searchVideos(q: string): Promise<YtVideo[]> {
  const query = q.trim().slice(0, 80);
  if (!query) return [];
  const key = process.env.YOUTUBE_API_KEY;
  if (key) {
    const p = new URLSearchParams({ part: 'snippet', type: 'video', maxResults: '12', q: query, key });
    try {
      const res = await fetch(`https://www.googleapis.com/youtube/v3/search?${p}`, { next: { revalidate: 86400 } });
      if (res.ok) {
        const j = (await res.json()) as { items?: { id?: { videoId?: string }; snippet?: { title?: string; publishedAt?: string } }[] };
        const list = (j.items || []).map((it) => ({ id: it.id?.videoId || '', title: decode(it.snippet?.title || ''), published: it.snippet?.publishedAt || '' })).filter((v) => v.id);
        if (list.length) return list;
      }
    } catch {
      /* fall back to the public page */
    }
  }
  try {
    const res = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`, { headers: HEADERS, next: { revalidate: 86400 } });
    if (!res.ok) return [];
    return fromPage(await res.text()).filter((v) => !v.live).slice(0, 12);
  } catch {
    return [];
  }
}

/** Videos from one channel. Search only ever looks inside that channel. */
export async function channelVideos(channel: string, mode: YtMode, q = ''): Promise<YtVideo[]> {
  const id = await channelId(channel);
  if (!id) return [];
  const query = q.trim().slice(0, 80);
  if (mode === 'search' && !query) return [];
  const key = process.env.YOUTUBE_API_KEY;
  if (key) {
    const viaApi = await api(id, mode, query, key);
    if (viaApi && viaApi.length) return viaApi;
  }
  if (mode === 'latest') {
    const feed = await rss(id);
    return feed.length ? feed : page(id, 'videos', 1800);
  }
  if (mode === 'streams') return page(id, 'streams', 1800);
  if (mode === 'search') return page(id, `search?query=${encodeURIComponent(query)}`, 600);
  // Top: the most-watched of the channel's recent uploads (livestreams have their own list).
  const [uploads, feed, streams] = await Promise.all([page(id, 'videos', 3600), rss(id), page(id, 'streams', 3600)]);
  const streamed = new Set(streams.map((v) => v.id));
  const videos = [...feed, ...uploads].filter((v) => !streamed.has(v.id) && !v.live);
  const all = new Map<string, YtVideo>();
  for (const v of videos.length ? videos : streams) {
    const had = all.get(v.id);
    all.set(v.id, { ...had, ...v, views: Math.max(had?.views || 0, v.views || 0) || undefined, published: had?.published || v.published });
  }
  return [...all.values()].filter((v) => v.views).sort((a, b) => (b.views || 0) - (a.views || 0));
}
