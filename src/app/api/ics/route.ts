// "Add to calendar": weekly gatherings repeat every week; events are one-off.

import { getPublishedContent } from '@/lib/store/public';
import { publicView } from '@/lib/render';
import { SITE_URL } from '@/lib/env';
import { todayIn } from '@/lib/util';
import type { EventItem, Gathering } from '@/lib/types';

const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const pad = (n: number) => String(n).padStart(2, '0');

function esc(s: string) {
  return (s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
}

/** Fold lines longer than 74 characters, as the calendar format requires. */
function fold(line: string) {
  if (line.length <= 74) return line;
  const parts: string[] = [];
  for (let i = 0; i < line.length; i += 73) parts.push((i ? ' ' : '') + line.slice(i, i + 73));
  return parts.join('\r\n');
}

function stamp() {
  return new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/** The next date (YYYYMMDD) that falls on this weekday, counting today. */
function nextDate(today: string, weekday: number) {
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + ((weekday - d.getUTCDay() + 7) % 7));
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
}

/** Understands "19:00", "7:00 PM", "7pm", "9 AM". */
function parseTime(t: string): [number, number] | null {
  const m = (t || '').trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (!m) return null;
  let h = parseInt(m[1], 10);
  const min = m[2] ? parseInt(m[2], 10) : 0;
  const ap = m[3]?.toLowerCase();
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  if (h > 23 || min > 59) return null;
  return [h, min];
}

function gatheringEvent(g: Gathering, today: string, tz: string, campus: string) {
  const [h, m] = parseTime(g.time) || [19, 0];
  return [
    'BEGIN:VEVENT',
    `UID:gathering-${g.id}@blw-ufh-alice`,
    `DTSTAMP:${stamp()}`,
    `DTSTART;TZID=${tz}:${nextDate(today, g.day)}T${pad(h)}${pad(m)}00`,
    `DURATION:PT${Math.max(15, g.durationMins || 120)}M`,
    `RRULE:FREQ=WEEKLY;BYDAY=${BYDAY[g.day]}`,
    `SUMMARY:${esc(g.name)}`,
    `LOCATION:${esc(g.venue || campus)}`,
    `DESCRIPTION:${esc([g.description, SITE_URL].filter(Boolean).join('\n'))}`,
    'END:VEVENT',
  ];
}

function oneOffEvent(e: EventItem, tz: string, campus: string) {
  const day = e.date.replace(/-/g, '');
  const time = parseTime(e.time);
  const lines = ['BEGIN:VEVENT', `UID:event-${e.id}@blw-ufh-alice`, `DTSTAMP:${stamp()}`];
  if (time && !e.endDate) {
    lines.push(`DTSTART;TZID=${tz}:${day}T${pad(time[0])}${pad(time[1])}00`, 'DURATION:PT2H');
  } else {
    const end = new Date(`${e.endDate || e.date}T12:00:00Z`);
    end.setUTCDate(end.getUTCDate() + 1);
    lines.push(
      `DTSTART;VALUE=DATE:${day}`,
      `DTEND;VALUE=DATE:${end.getUTCFullYear()}${pad(end.getUTCMonth() + 1)}${pad(end.getUTCDate())}`,
    );
  }
  lines.push(
    `SUMMARY:${esc(e.title)}`,
    `LOCATION:${esc(e.venue || campus)}`,
    `DESCRIPTION:${esc([e.description, e.time ? `Time: ${e.time}` : '', e.link || SITE_URL].filter(Boolean).join('\n'))}`,
    'END:VEVENT',
  );
  return lines;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const content = publicView(await getPublishedContent());
  const s = content.settings;
  const tz = s.timeZone || 'Africa/Johannesburg';
  const today = todayIn(tz);
  const g = url.searchParams.get('g');
  const eventId = url.searchParams.get('event');

  let events: string[][] = [];
  let name = 'blw-ufh-alice';
  if (eventId) {
    const e = content.events.find((x) => x.id === eventId && !x.hidden && x.date);
    if (e) {
      events = [oneOffEvent(e, tz, s.campus)];
      name = e.id;
    }
  } else {
    const list = content.gatherings.filter((x) => !x.hidden && (g === 'all' || !g || x.id === g));
    events = list.map((x) => gatheringEvent(x, today, tz, s.campus));
    if (list.length === 1) name = list[0].id;
  }
  if (!events.length) return new Response('Not found', { status: 404 });

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//BLW UFH Alice//Website//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${esc(s.shortName)}`,
    ...(tz === 'Africa/Johannesburg'
      ? [
          'BEGIN:VTIMEZONE',
          'TZID:Africa/Johannesburg',
          'BEGIN:STANDARD',
          'DTSTART:19700101T000000',
          'TZOFFSETFROM:+0200',
          'TZOFFSETTO:+0200',
          'TZNAME:SAST',
          'END:STANDARD',
          'END:VTIMEZONE',
        ]
      : []),
    ...events.flat(),
    'END:VCALENDAR',
  ];
  return new Response(lines.map(fold).join('\r\n') + '\r\n', {
    headers: {
      'content-type': 'text/calendar; charset=utf-8',
      'content-disposition': `attachment; filename="${name.replace(/[^\w-]/g, '')}.ics"`,
      'cache-control': 'public, max-age=300',
    },
  });
}
