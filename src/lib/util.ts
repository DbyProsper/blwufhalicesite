import type { Block, Cell, EventItem, Gathering, Page, SiteContent } from './types';
import { seedContent } from './seed';
import { ABOUT_LEADERS, ATTEND_PAGE, HOME_LEADERS, HOME_LINKS, MEDIA_VIDEOS, MEDIA_YOUTUBE, PRIVACY_PAGE } from './seed-extra';

export function uid(prefix = 'id') {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
}

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(' ');
}

/** The search words of a YouTube search-results link ("youtube.com/results?search_query=…"), or "". */
export function youtubeSearchQuery(url: string): string {
  try {
    const u = new URL(url);
    if (!/(^|\.)youtube\.com$/.test(u.hostname) || u.pathname !== '/results') return '';
    return (u.searchParams.get('search_query') || u.searchParams.get('q') || '').trim().slice(0, 80);
  } catch {
    return '';
  }
}

/** A link to the "I'm new here" page, which is only for first-time visitors. */
export const isNewHereLink = (href?: string | null) => !!href && /^\/new-here(?:[/?#]|$)/.test(href);

export function isExternal(href: string) {
  return /^(https?:)?\/\//.test(href) || href.startsWith('mailto:') || href.startsWith('tel:');
}

export function whatsappLink(number: string, text = '') {
  const digits = (number || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  const intl = digits.startsWith('0') ? `27${digits.slice(1)}` : digits;
  return `https://wa.me/${intl}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

export function slugify(s: string) {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function youtubeEmbed(url: string) {
  if (!url) return '';
  const m =
    url.match(/youtu\.be\/([\w-]{6,})/) ||
    url.match(/[?&]v=([\w-]{6,})/) ||
    url.match(/youtube\.com\/(?:embed|shorts|live)\/([\w-]{6,})/);
  return m ? `https://www.youtube-nocookie.com/embed/${m[1]}` : '';
}

// A [PLACEHOLDER] is text in square brackets that is not a markdown link ([text](url)).
const PH_ONE = /\[[^\]\n]+\](?!\()/;
const PH_ALL = new RegExp(PH_ONE.source, 'g');

/** True when a value still contains a [PLACEHOLDER]. */
export function isPlaceholder(s: string | undefined | null) {
  return !!s && PH_ONE.test(s);
}

/** Every [PLACEHOLDER] still in a value, with where it is. */
export function findPlaceholders(value: unknown, path: (string | number)[] = []): { path: (string | number)[]; text: string }[] {
  if (typeof value === 'string') return isPlaceholder(value) ? [{ path, text: value }] : [];
  if (Array.isArray(value)) return value.flatMap((v, i) => findPlaceholders(v, [...path, i]));
  if (isObj(value)) return Object.entries(value).flatMap(([k, v]) => findPlaceholders(v, [...path, k]));
  return [];
}

// Long text keeps its real sentences when a placeholder is removed; short fields go blank.
const PARTIAL_KEYS = new Set(['body', 'description', 'text', 'summary', 'intro', 'note', 'a']);

function stripString(s: string, key: string) {
  if (!isPlaceholder(s)) return s;
  if (!PARTIAL_KEYS.has(key)) return '';
  return s
    .replace(PH_ALL, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** The live site never shows [PLACEHOLDERS]: they are removed or left blank. Preview keeps them. */
export function stripPlaceholders<T>(value: T, key = ''): T {
  if (typeof value === 'string') return stripString(value, key) as T;
  if (Array.isArray(value)) {
    const out = value.map((v) => stripPlaceholders(v, key));
    return (out.every((v) => typeof v === 'string') ? out.filter(Boolean) : out) as T;
  }
  if (isObj(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = stripPlaceholders(v, k);
    return out as T;
  }
  return value;
}

/** Today's date (YYYY-MM-DD) in the site's time zone. */
export function todayIn(timeZone: string, now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** Where to send someone after signing in: only paths on this site. */
export function safeNext(next: string | null | undefined, fallback = '/admin') {
  return next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : fallback;
}

/** The most recent Sunday (today if it is Sunday), YYYY-MM-DD, in the site's time zone. */
export function lastSunday(timeZone: string, now = new Date()) {
  const d = new Date(`${todayIn(timeZone, now)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  return d.toISOString().slice(0, 10);
}

/** Only allow plain hex colours into CSS. */
export function safeColor(c: string, fallback: string) {
  return /^#[0-9a-f]{3,8}$/i.test((c || '').trim()) ? c.trim() : fallback;
}

function isObj(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

/** Fill any missing keys from `base` (objects only; arrays and values from `value` win). */
export function withDefaults<T>(value: unknown, base: T): T {
  if (!isObj(base)) return (value === undefined || value === null ? base : value) as T;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  if (isObj(value)) {
    for (const k of Object.keys(value)) {
      const b = (base as Record<string, unknown>)[k];
      out[k] = isObj(b) ? withDefaults(value[k], b) : value[k] === undefined ? b : value[k];
    }
  }
  return out as T;
}

const blankImg = { src: '', alt: '' };
const ITEM_DEFAULTS = {
  gathering: { image: blankImg, imageDate: '' },
  event: { registration: { enabled: false, capacity: 0, closes: '', question: '', attendance: false } },
  cell: { leaderPhoto: blankImg },
};

function eachWithDefaults<T>(list: unknown, fallback: T[], base: Partial<T>): T[] {
  if (!Array.isArray(list)) return fallback;
  return list.filter(isObj).map((item) => withDefaults(item, base as T));
}

function normalizeBlock(b: Block): Block {
  if (b.type === 'hero') return { ...b, typewriter: b.typewriter ?? true };
  if (b.type === 'gallery') return { ...b, images: (b.images || []).map((i) => ({ ...i, video: i.video ?? '' })) };
  return b;
}

/** Content saved before version 2 gets the new sections: leaders, quick links, videos, privacy and attendance pages. */
function upgradePages(pages: Page[]): Page[] {
  const out = pages.map((p) => ({ ...p, blocks: [...p.blocks] }));
  const insertAfter = (page: Page | undefined, block: Block, afterType: Block['type']) => {
    if (!page || page.blocks.some((x) => x.type === block.type)) return;
    const at = page.blocks.findIndex((x) => x.type === afterType);
    page.blocks.splice(at < 0 ? page.blocks.length : at + 1, 0, block);
  };
  const home = out.find((p) => p.slug === '');
  insertAfter(home, HOME_LINKS, 'hero');
  insertAfter(home, HOME_LEADERS, 'pillars');
  insertAfter(out.find((p) => p.slug === 'about'), ABOUT_LEADERS, 'richText');
  const media = out.find((p) => p.slug === 'media');
  insertAfter(media, MEDIA_VIDEOS, 'message');
  insertAfter(media, MEDIA_YOUTUBE, 'messageArchive');
  if (!out.some((p) => p.slug === PRIVACY_PAGE.slug)) out.push(PRIVACY_PAGE);
  if (!out.some((p) => p.slug === ATTEND_PAGE.slug)) out.push(ATTEND_PAGE);
  return out;
}

/** Make sure stored content has every field this version of the site expects. */
export function normalizeContent(raw: unknown): SiteContent {
  const c = (isObj(raw) ? raw : {}) as Partial<SiteContent> & { version?: number };
  let pages = Array.isArray(c.pages) && c.pages.length ? c.pages : seedContent.pages;
  if ((c.version ?? 1) < 2 && pages !== seedContent.pages) pages = upgradePages(pages);
  return {
    version: 2,
    settings: withDefaults(c.settings, seedContent.settings),
    gatherings: eachWithDefaults(c.gatherings, seedContent.gatherings, ITEM_DEFAULTS.gathering as Partial<Gathering>),
    messages: Array.isArray(c.messages) ? c.messages : seedContent.messages,
    events: eachWithDefaults(c.events, seedContent.events, ITEM_DEFAULTS.event as Partial<EventItem>),
    ministries: Array.isArray(c.ministries) ? c.ministries : seedContent.ministries,
    cells: eachWithDefaults(c.cells, seedContent.cells, ITEM_DEFAULTS.cell as Partial<Cell>),
    leaders: Array.isArray(c.leaders) ? c.leaders : seedContent.leaders,
    videos: Array.isArray(c.videos) ? c.videos : seedContent.videos,
    resources: Array.isArray(c.resources) ? c.resources : seedContent.resources,
    pages: pages.map((p) => ({ ...p, blocks: (p.blocks || []).map(normalizeBlock) })),
  };
}

export function latestMessage(content: SiteContent) {
  return [...content.messages].sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0];
}

export function formatDate(iso: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' }) {
  if (!iso) return '';
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-GB', { ...opts, timeZone: 'UTC' }).format(d);
}

/* ---------- photo framing ---------- */
// Admins frame a photo (move it and zoom in) once; the framing travels with the photo's address
// as "#f=x,y,zoom", so every place that shows it (circles, cards, banners) uses the same framing.

export type Focus = { x: number; y: number; zoom: number };
const FOCUS_RE = /#f=(\d{1,3}(?:\.\d+)?),(\d{1,3}(?:\.\d+)?),(\d(?:\.\d+)?)$/;

export function readFocus(src: string | undefined | null): Focus | null {
  const m = (src || '').match(FOCUS_RE);
  if (!m) return null;
  const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
  return { x: clamp(Number(m[1]), 0, 100), y: clamp(Number(m[2]), 0, 100), zoom: clamp(Number(m[3]), 1, 4) };
}

/** The photo's address without its framing. */
export const plainSrc = (src: string | undefined | null) => (src || '').replace(FOCUS_RE, '');

export function withFocus(src: string, f: Focus | null) {
  const base = plainSrc(src);
  if (!base || !f || (Math.round(f.x) === 50 && Math.round(f.y) === 50 && f.zoom <= 1.001)) return base;
  return `${base}#f=${f.x.toFixed(1)},${f.y.toFixed(1)},${f.zoom.toFixed(2)}`;
}

/** Inline style for an <img> that fills its frame (object-fit: cover) with the admin's framing. */
export function focusStyle(src: string | undefined | null): import('react').CSSProperties | undefined {
  const f = readFocus(src);
  if (!f) return undefined;
  return {
    objectFit: 'cover',
    objectPosition: `${f.x}% ${f.y}%`,
    transform: f.zoom > 1 ? `scale(${f.zoom})` : undefined,
    transformOrigin: `${f.x}% ${f.y}%`,
  };
}
