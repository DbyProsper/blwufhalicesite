import type { Gathering } from './types';

export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function formatTime(hhmm: string) {
  const [h, m] = (hhmm || '0:0').split(':').map((n) => parseInt(n, 10) || 0);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function shortTime(hhmm: string) {
  const [h, m] = (hhmm || '0:0').split(':').map((n) => parseInt(n, 10) || 0);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m ? `${h12}:${String(m).padStart(2, '0')} ${suffix}` : `${h12} ${suffix}`;
}

/** Wall-clock parts of `date` in `timeZone`, as if that wall clock were UTC. */
function zonedNow(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(date);
  const get = (t: string) => parseInt(parts.find((p) => p.type === t)?.value || '0', 10);
  return Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
}

/** How long a gathering runs: its set length, 2 hours if not set, never more than 4 hours. */
export const gatheringMins = (g: { durationMins?: number }) => Math.min(240, Math.max(15, g.durationMins || 120));

export type NextUp = { gathering: Gathering; live: boolean; msLeft: number; startsAt: number };

/** The gathering that is on now, or the next one to start. */
export function nextGathering(gatherings: Gathering[], timeZone = 'Africa/Johannesburg', now = new Date()): NextUp | null {
  const list = gatherings.filter((g) => !g.hidden);
  if (!list.length) return null;
  const t = zonedNow(now, timeZone);
  const today = new Date(t);
  const base = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  let best: NextUp | null = null;
  for (const g of list) {
    const [h, m] = (g.time || '0:0').split(':').map((n) => parseInt(n, 10) || 0);
    let start = base + ((g.day - today.getUTCDay() + 7) % 7) * 864e5 + (h * 60 + m) * 6e4;
    if (start + gatheringMins(g) * 6e4 <= t) start += 7 * 864e5;
    const live = start <= t;
    const c: NextUp = { gathering: g, live, msLeft: Math.max(0, start - t), startsAt: start };
    if (!best || (live && !best.live) || (!best.live && !live && start < best.startsAt)) best = c;
  }
  return best;
}

export function splitCountdown(ms: number) {
  const s = Math.floor(ms / 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return [
    { v: pad(Math.floor(s / 86400)), l: 'days' },
    { v: pad(Math.floor((s % 86400) / 3600)), l: 'hrs' },
    { v: pad(Math.floor((s % 3600) / 60)), l: 'min' },
    { v: pad(s % 60), l: 'sec' },
  ];
}

export function sortByWeek(gatherings: Gathering[]) {
  // Monday-first week order feels natural for students.
  const order = (d: number) => (d + 6) % 7;
  return [...gatherings].sort((a, b) => order(a.day) - order(b.day) || a.time.localeCompare(b.time));
}
