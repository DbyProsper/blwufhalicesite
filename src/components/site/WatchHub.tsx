'use client';

// The Watch section: Pastor Chris, LoveWorld Singers and any other channel the admin lists.
// Top videos, the latest, past livestreams, and a search that stays inside the chosen channel(s).
// Everything plays right here.

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { cx } from '@/lib/util';
import { Icon } from './icons';
import { SaveButton } from './ExtrasClient';

export type WatchVideo = { id: string; title: string; published: string; when?: string; views?: number; live?: boolean; channel?: string };
type Mode = 'top' | 'latest' | 'streams' | 'search';

const MODES: { id: Exclude<Mode, 'search'>; label: string }[] = [
  { id: 'top', label: 'Top' },
  { id: 'latest', label: 'Latest' },
  { id: 'streams', label: 'Past livestreams' },
];

function views(n?: number) {
  if (!n) return '';
  if (n >= 1e6) return `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M views`;
  if (n >= 1e3) return `${Math.round(n / 1e3)}K views`;
  return `${n} views`;
}

function when(v: WatchVideo) {
  if (v.published) return new Date(v.published).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  return v.when || '';
}

export function WatchHub({
  blockId,
  channels,
  initial,
  initialMode,
}: {
  blockId: string;
  channels: { name: string }[];
  initial: WatchVideo[];
  channelUrl?: string;
  initialMode: 'top' | 'latest';
}) {
  const [tab, setTab] = useState(0); // channels.length = all channels
  const [mode, setMode] = useState<Mode>(initialMode);
  const [q, setQ] = useState('');
  const [asked, setAsked] = useState('');
  const [videos, setVideos] = useState<WatchVideo[]>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [current, setCurrent] = useState<WatchVideo | null>(initial[0] || null);
  const [playing, setPlaying] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const loaded = useRef(`0|${initialMode}|`); // what the list on screen is for (same shape as the key below)
  const seq = useRef(0);
  /** A video was asked for in the address (from Saved or a message), so loading a list must not replace it. */
  const linked = useRef(false);
  const all = tab >= channels.length;
  const scope = all ? 'all our channels' : channels[tab]?.name || 'this channel';

  async function load(m: Mode, query = '') {
    const my = ++seq.current;
    setBusy(true);
    setError('');
    const p = new URLSearchParams({ b: blockId, t: String(Math.min(tab, channels.length - 1)), mode: m });
    if (all) p.set('all', '1');
    if (query) p.set('q', query);
    try {
      const res = await fetch(`/api/youtube?${p}`);
      const out = (await res.json()) as { videos?: WatchVideo[]; error?: string };
      if (my !== seq.current) return; // a newer request replaced this one
      if (!res.ok) throw new Error(out.error || 'Could not load videos.');
      const list = out.videos || [];
      setVideos(list);
      if (list.length && !linked.current && (!current || m !== 'search')) {
        setCurrent(list[0]);
        setPlaying(false);
      }
    } catch (e) {
      if (my !== seq.current) return;
      setError(e instanceof Error ? e.message : 'Could not load videos.');
      setVideos([]);
    } finally {
      if (my === seq.current) setBusy(false);
    }
  }

  // Changing channel or list reloads; the first render uses the server's list.
  useEffect(() => {
    const key = `${tab}|${mode}|${mode === 'search' ? asked : ''}`;
    if (key === loaded.current) return;
    // The visitor picked another list: from now on the first video of it shows.
    if (key !== `0|${initialMode}|`) linked.current = false;
    loaded.current = key;
    if (mode === 'search') {
      if (asked) void load('search', asked);
    } else void load(mode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, mode, asked]);

  // Arriving from the homepage's "Watch Pastor Chris" button, or from a saved video
  // (/media?v=ID&t=title#watch): bring the player into view and play that video here.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const v = q.get('v') || '';
    if (/^[\w-]{11}$/.test(v)) {
      linked.current = true;
      const known = initial.find((x) => x.id === v);
      setCurrent(known || { id: v, title: (q.get('t') || 'Saved video').slice(0, 140), published: '' });
      setPlaying(true);
    }
    if (window.location.hash === '#watch' || v) stage.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function search(e: FormEvent) {
    e.preventDefault();
    const query = q.trim();
    if (!query) return;
    setAsked(query);
    if (mode === 'search' && query === asked) void load('search', query);
    else setMode('search');
  }

  function play(v: WatchVideo) {
    setCurrent(v);
    setPlaying(true);
    // Bring the player itself to the top of the screen, so it plays right here where you can see it.
    stage.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <div className="watch">
      <div className="watch-bar">
        <div className="watch-tabs" role="tablist" aria-label="Channel">
          {channels.map((c, i) => (
            <button key={c.name + i} type="button" role="tab" aria-selected={tab === i} className={cx('watch-tab', tab === i && 'is-on')} onClick={() => setTab(i)}>
              {c.name}
            </button>
          ))}
          {channels.length > 1 && (
            <button type="button" role="tab" aria-selected={all} className={cx('watch-tab', all && 'is-on')} onClick={() => setTab(channels.length)}>
              All channels
            </button>
          )}
        </div>
        <form className="watch-search" onSubmit={search} role="search">
          <Icon name="search" size={17} />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={`Search ${scope}…`}
            aria-label={`Search ${scope}`}
            maxLength={80}
          />
          <button className="btn btn-gold btn-sm" disabled={busy || !q.trim()}>
            Search
          </button>
        </form>
      </div>
      <div className="watch-modes">
        {MODES.map((m) => (
          <button key={m.id} type="button" className={cx('chip', mode === m.id && 'is-on')} onClick={() => setMode(m.id)}>
            {m.label}
          </button>
        ))}
        {asked && (
          <button type="button" className={cx('chip', mode === 'search' && 'is-on')} onClick={() => setMode('search')}>
            <Icon name="search" size={13} /> “{asked}”
          </button>
        )}
        <span className="small muted watch-scope">
          {mode === 'search' ? `Results from ${scope} only` : mode === 'top' ? `Most watched on ${scope}` : ''}
        </span>
      </div>

      <div className="yt">
        <div className="yt-stage" ref={stage} id="watch-player">
          {current ? (
            <>
              {playing ? (
                <iframe
                  key={current.id}
                  src={`https://www.youtube-nocookie.com/embed/${current.id}?autoplay=1&playsinline=1&rel=0`}
                  title={current.title}
                  allow="autoplay; encrypted-media; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <button type="button" className="yt-cover" onClick={() => setPlaying(true)} aria-label={`Play ${current.title}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`https://i.ytimg.com/vi/${current.id}/hqdefault.jpg`} alt="" />
                  <span className="video-play video-play-lg">
                    <Icon name="play" size={30} />
                  </span>
                </button>
              )}
              <div className="yt-now">
                <strong>{current.title}</strong>
                <span className="video-actions">
                  <SaveButton
                    item={{
                      key: `yt:${current.id}`,
                      kind: 'youtube',
                      title: current.title,
                      url: `https://www.youtube.com/watch?v=${current.id}`,
                      image: `https://i.ytimg.com/vi/${current.id}/mqdefault.jpg`,
                    }}
                  />
                </span>
              </div>
            </>
          ) : (
            <div className="empty">
              <p>No videos to show yet.</p>
            </div>
          )}
        </div>
        <div className="yt-side">
          {busy && <p className="muted small watch-status">Loading…</p>}
          {error && <p className="form-error">{error}</p>}
          {!busy && !error && !videos.length && (
            <p className="muted small watch-status">{mode === 'search' ? `Nothing found on ${scope} for “${asked}”.` : 'Nothing here yet.'}</p>
          )}
          <ol className={cx('yt-list', busy && 'is-busy')}>
            {videos.map((v) => (
              <li key={v.id}>
                <button type="button" className={cx('yt-item', v.id === current?.id && 'is-active')} onClick={() => play(v)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`} alt="" loading="lazy" />
                  <span>
                    <b>{v.title}</b>
                    <small>{[all && v.channel, views(v.views), when(v), v.live && 'Live now'].filter(Boolean).join(' · ')}</small>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}
