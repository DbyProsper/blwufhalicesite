import type { SiteContent } from './types';
import { seedContent } from './seed';

export function uid(prefix = 'id') {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
}

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(' ');
}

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

/** Make sure stored content has every field this version of the site expects. */
export function normalizeContent(raw: unknown): SiteContent {
  const c = (isObj(raw) ? raw : {}) as Partial<SiteContent>;
  return {
    version: 1,
    settings: withDefaults(c.settings, seedContent.settings),
    gatherings: Array.isArray(c.gatherings) ? c.gatherings : seedContent.gatherings,
    messages: Array.isArray(c.messages) ? c.messages : seedContent.messages,
    events: Array.isArray(c.events) ? c.events : seedContent.events,
    ministries: Array.isArray(c.ministries) ? c.ministries : seedContent.ministries,
    cells: Array.isArray(c.cells) ? c.cells : seedContent.cells,
    pages: Array.isArray(c.pages) && c.pages.length ? c.pages : seedContent.pages,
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
