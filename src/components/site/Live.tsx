'use client';

// Everything that depends on "right now": the next-gathering pill, the countdown and the
// "Next up / Live now" badges. They render a neutral version on the server and fill in after load.

import { useEffect, useState } from 'react';
import type { Gathering } from '@/lib/types';
import { DAYS, DAYS_SHORT, formatTime, nextGathering, shortTime, splitCountdown } from '@/lib/schedule';
import { cx } from '@/lib/util';
import { Icon } from './icons';
import { GatheringActions, GatheringPicture } from './Church';

function useNow(everyMs: number) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = window.setInterval(() => setNow(new Date()), everyMs);
    return () => window.clearInterval(t);
  }, [everyMs]);
  return now;
}

export function NextUpPill({ gatherings, timeZone }: { gatherings: Gathering[]; timeZone: string }) {
  const now = useNow(30_000);
  const next = now ? nextGathering(gatherings, timeZone, now) : null;
  const g = next?.gathering;
  return (
    <span className={cx('pill', next?.live && 'pill-live')} data-reveal="">
      <span className="dot" aria-hidden="true" />
      {!g ? (
        <span>Gathering this week on campus</span>
      ) : next.live ? (
        <span>
          Live now · <b>{g.name}</b>
        </span>
      ) : (
        <span>
          Next: <b>{g.name}</b> · {DAYS_SHORT[g.day]} {shortTime(g.time)}
        </span>
      )}
    </span>
  );
}

export function Countdown({
  gatherings,
  timeZone,
  note,
  campus,
}: {
  gatherings: Gathering[];
  timeZone: string;
  note: string;
  campus: string;
}) {
  const now = useNow(1000);
  const next = now ? nextGathering(gatherings, timeZone, now) : null;
  if (!gatherings.some((g) => !g.hidden)) return null;
  const g = next?.gathering;
  const parts = splitCountdown(next?.msLeft ?? 0);
  return (
    <div className={cx('countdown', next?.live && 'is-live')} data-reveal="" aria-live="off">
      {next?.live ? (
        <div className="countdown-live">
          <span className="dot" aria-hidden="true" />
          <div>
            <strong>{g?.name} is on now</strong>
            <span>
              {g?.venue || campus}
              {note ? ` · ${note}` : ''}
            </span>
          </div>
        </div>
      ) : (
        <>
          <div className="countdown-boxes" role="timer" aria-label={g ? `Time until ${g.name}` : 'Time until the next gathering'}>
            {parts.map((p) => (
              <div className="cd-box" key={p.l}>
                <span className="cd-num">{now ? p.v : '--'}</span>
                <span className="cd-label">{p.l}</span>
              </div>
            ))}
          </div>
          <p className="countdown-caption">
            {g ? (
              <>
                until <b>{g.name}</b> · {DAYS[g.day]} {formatTime(g.time)}
                {g.venue ? ` · ${g.venue}` : note ? ` · ${note}` : ''}
              </>
            ) : (
              'until our next gathering'
            )}
          </p>
        </>
      )}
    </div>
  );
}

/** Weekly gathering cards, with the next (or live) one highlighted. */
export function GatheringCards({
  gatherings,
  timeZone,
  showVenue,
  campus,
  consentText,
}: {
  gatherings: Gathering[];
  timeZone: string;
  showVenue: boolean;
  campus: string;
  consentText?: string;
}) {
  const now = useNow(60_000);
  const next = now ? nextGathering(gatherings, timeZone, now) : null;
  return (
    <div className="gather-grid">
      {gatherings.map((g, i) => {
        const isNext = next?.gathering.id === g.id;
        return (
          <article
            key={g.id}
            className={cx('gather-card', `accent-${g.accent}`, isNext && 'is-next')}
            data-reveal=""
            style={{ ['--d' as string]: `${i * 80}ms` }}
          >
            <GatheringPicture g={g} timeZone={timeZone} />
            <div className="gather-top">
              <span className="gather-day">{DAYS[g.day]}</span>
              {isNext && <span className={cx('badge', next?.live && 'badge-live')}>{next?.live ? 'Live now' : 'Next up'}</span>}
            </div>
            <div className="gather-time">{formatTime(g.time)}</div>
            <h3 className="gather-name">{g.name}</h3>
            {g.description && <p className="gather-desc">{g.description}</p>}
            {showVenue && (
              <p className="gather-venue">
                <Icon name="pin" size={16} />
                <span>{g.venue || campus}</span>
              </p>
            )}
            <div className="gather-actions">
              <a className="chip-link" href={`/api/ics?g=${encodeURIComponent(g.id)}`}>
                <Icon name="calendar" size={16} /> Add to calendar
              </a>
              {g.mapUrl && (
                <a className="chip-link" href={g.mapUrl} target="_blank" rel="noopener noreferrer">
                  <Icon name="pin" size={16} /> Directions
                </a>
              )}
            </div>
            <GatheringActions g={g} consentText={consentText} />
          </article>
        );
      })}
    </div>
  );
}
