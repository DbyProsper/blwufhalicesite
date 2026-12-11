'use client';

// The welcome tour for new members. It floats over every page (not just the account page) and
// remembers its step for this visit, so "See the gatherings" opens that page and the tour carries on there.

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { cx } from '@/lib/util';
import { Icon } from './icons';
import { useMember } from './Member';

type Step = {
  title: string;
  text: string;
  icon: Parameters<typeof Icon>[0]['name'];
  link?: { href: string; label: string };
  /** A tab of the account page. */
  tab?: string;
};

const TOUR: Step[] = [
  {
    title: 'Record your own attendance',
    text: 'At every gathering, open the site and tap “I’m here” (on your account page or at /attend). One tap: your details come from your profile.',
    icon: 'check',
    link: { href: '/attend', label: 'See the register' },
  },
  {
    title: '“I will be there!” and “Please remind me”',
    text: 'Every weekly gathering has these two buttons. Tell us you’re coming, or ask for a reminder before it starts.',
    icon: 'bell',
    link: { href: '/gatherings', label: 'See the gatherings' },
  },
  {
    title: 'Register for events',
    text: 'Special programmes have a Register button. Your place is saved with your profile.',
    icon: 'calendar',
    link: { href: '/events', label: 'See events' },
  },
  {
    title: 'Save, watch and read',
    text: 'Tap the heart on any video or message to keep it under Saved. Watch messages and read the Bible right here on the Media page.',
    icon: 'heart',
    link: { href: '/media', label: 'Open Media' },
  },
  {
    title: 'Serve in a department',
    text: 'Ask to join the Ushers, Technical team, LoveWorld Singers or Prayer team. The head approves you, and you’ll get your team’s resources here.',
    icon: 'users',
    tab: 'dept',
  },
  {
    title: 'Your preferences follow you',
    text: 'Light or dark mode and your saved items are remembered on every device you sign in on.',
    icon: 'sparkle',
    tab: 'settings',
  },
];

const KEY = 'blw-tour';
type State = { step: number; welcome: string } | null;

function read(): State {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as State) : null;
  } catch {
    return null;
  }
}
function write(s: State) {
  try {
    if (s) window.sessionStorage.setItem(KEY, JSON.stringify(s));
    else window.sessionStorage.removeItem(KEY);
  } catch {
    /* private mode: the tour just won't survive a reload */
  }
  window.dispatchEvent(new Event(KEY));
}

/** Start (or restart) the tour from the welcome screen. */
export function startTour(welcome = '') {
  write({ step: -1, welcome });
}
export const tourRunning = () => !!read();

/** Asks the account page to show one of its tabs (it listens for this). */
export const ACCOUNT_TAB_EVENT = 'blw-account-tab';

export function TourHost() {
  const { member, savePrefs } = useMember();
  const router = useRouter();
  const [state, setState] = useState<State>(null);

  useEffect(() => {
    const sync = () => setState(read());
    sync();
    window.addEventListener(KEY, sync);
    return () => window.removeEventListener(KEY, sync);
  }, []);

  const close = useCallback(() => {
    write(null);
    void savePrefs({ toured: true });
  }, [savePrefs]);

  if (!state || !member) return null;
  const i = state.step;
  const step = i >= 0 ? TOUR[i] : null;
  const go = (n: number) => write({ ...state, step: n });

  return (
    <aside className="tour-dock" role="dialog" aria-label="Welcome tour">
      <div className="tour-dock-head">
        <span className="tour-dock-count">{i < 0 ? `Welcome, ${member.first_name}!` : `${i + 1} of ${TOUR.length}`}</span>
        <button type="button" className="icon-btn" onClick={close} aria-label="Close the tour">
          <Icon name="close" size={18} />
        </button>
      </div>
      <div className="tour">
        <span className="tour-icon">
          <Icon name={step ? step.icon : 'sparkle'} size={26} />
        </span>
        {!step ? (
          <>
            <p className="lead">{state.welcome || 'Welcome to the family! Here is everything your account can do.'}</p>
            <p className="muted">A quick tour: six things, about a minute.</p>
          </>
        ) : (
          <>
            <h3 className="h3">{step.title}</h3>
            <p>{step.text}</p>
            {step.link && (
              <button type="button" className="chip-link" onClick={() => router.push(step.link!.href)}>
                {step.link.label} →
              </button>
            )}
            {step.tab && (
              <button
                type="button"
                className="chip-link"
                onClick={() => {
                  if (window.location.pathname === '/account') {
                    window.dispatchEvent(new CustomEvent(ACCOUNT_TAB_EVENT, { detail: step.tab }));
                  } else router.push(`/account?tab=${step.tab}`);
                }}
              >
                Show me →
              </button>
            )}
          </>
        )}
        <div className="tour-dots" aria-hidden="true">
          {TOUR.map((_, j) => (
            <span key={j} className={cx(j === i && 'is-on', j < i && 'is-done')} />
          ))}
        </div>
        <div className="btn-row tour-actions">
          {i < TOUR.length - 1 && (
            <button type="button" className="btn btn-text btn-sm" onClick={close}>
              Skip
            </button>
          )}
          {i > -1 && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => go(i - 1)}>
              Back
            </button>
          )}
          <button type="button" className="btn btn-gold btn-sm" onClick={() => (i >= TOUR.length - 1 ? close() : go(i + 1))}>
            <span>{i < 0 ? 'Show me' : i >= TOUR.length - 1 ? 'Done' : 'Next'}</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
