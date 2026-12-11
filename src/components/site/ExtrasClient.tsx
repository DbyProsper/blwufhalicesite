'use client';

// Interactive pieces: the typewriter heading, muted-until-tapped videos, the video library with
// save/download, the YouTube channel player and the in-site Rhapsody reader.

import Link from 'next/link';
import { Fragment, useEffect, useRef, useState } from 'react';
import type { VideoItem } from '@/lib/types';
import { cx, formatDate, youtubeEmbed } from '@/lib/util';
import { Icon } from './icons';
import { useMember } from './Member';
import { SiteModal } from './Church';

/* ---------- typewriter ---------- */

export function Typewriter({ text, highlight, className }: { text: string; highlight?: string; className?: string }) {
  const full = `${text}${highlight || ''}`;
  const [n, setN] = useState(full.length);
  const [animate, setAnimate] = useState(false);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setAnimate(true);
    let i = 0;
    let dir = 1;
    let t = 0;
    const step = () => {
      i += dir;
      setN(i);
      let wait = dir > 0 ? 70 + Math.random() * 60 : 35;
      if (dir > 0 && i >= full.length) {
        dir = -1;
        wait = 2600; // hold the full line
      } else if (dir < 0 && i <= 0) {
        dir = 1;
        wait = 600;
      }
      t = window.setTimeout(step, wait);
    };
    setN(0);
    t = window.setTimeout(step, 700);
    return () => window.clearTimeout(t);
  }, [full]);

  const typed = full.slice(0, n);
  const mainPart = typed.slice(0, text.length);
  const hlPart = typed.slice(text.length);
  const lines = mainPart.split('\n');
  return (
    <h1 className={cx('typewriter', className)} aria-label={full.replace(/\n/g, ' ')}>
      <span aria-hidden="true" className="tw-ghost">
        {/* Reserves the full height so the page does not jump while typing. */}
        {text.split('\n').map((l, i) => (
          <Fragment key={i}>
            {i > 0 && <br />}
            {l}
          </Fragment>
        ))}
        {highlight && <span className="hl">{highlight}</span>}
      </span>
      <span aria-hidden="true" className="tw-live">
        {lines.map((l, i) => (
          <Fragment key={i}>
            {i > 0 && <br />}
            {l}
          </Fragment>
        ))}
        {hlPart && <span className="hl">{hlPart}</span>}
        <span className={cx('tw-caret', animate && 'is-on')} />
      </span>
    </h1>
  );
}

/* ---------- videos ---------- */

const isFile = (src: string) => /\.(mp4|webm|mov|m4v)(\?|$)/i.test(src) || /\/storage\/v1\/object\/public\//.test(src);

let playing: HTMLVideoElement | null = null;

/** Plays muted (as browsers require for autoplay); a button turns the sound on. */
export function MutedVideo({ src, poster, title, autoPlay = true }: { src: string; poster?: string; title?: string; autoPlay?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const yt = youtubeEmbed(src);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    // iOS Safari only autoplays when the element itself carries the muted attribute; React sets just the
    // property, so set all three before any play() call.
    v.muted = true;
    v.defaultMuted = true;
    v.setAttribute('muted', '');
    v.setAttribute('playsinline', '');
    v.setAttribute('webkit-playsinline', '');
    if (!autoPlay) return;
    const tryPlay = () => {
      // One video at a time: phones run out of memory decoding several at once.
      if (playing && playing !== v && !playing.paused) playing.pause();
      playing = v;
      if (v.paused) v.play().catch(() => {});
    };
    // Only play while mostly on screen, to save data and memory.
    let visible = false;
    const io = new IntersectionObserver(
      ([e]) => {
        visible = e.isIntersecting;
        if (visible) tryPlay();
        else {
          v.pause();
          if (playing === v) playing = null;
        }
      },
      { threshold: 0.6 },
    );
    io.observe(v);
    // iOS may not have data yet when it scrolls into view; retry once it can play.
    const onReady = () => visible && tryPlay();
    v.addEventListener('loadeddata', onReady);
    v.addEventListener('canplay', onReady);
    return () => {
      io.disconnect();
      if (playing === v) playing = null;
      v.removeEventListener('loadeddata', onReady);
      v.removeEventListener('canplay', onReady);
    };
  }, [autoPlay, src]);

  if (yt) {
    return (
      <span className="mvideo">
        <iframe
          src={`${yt}?mute=1&autoplay=${autoPlay ? 1 : 0}&playsinline=1&rel=0`}
          title={title || 'Video'}
          loading="lazy"
          allow="autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
        />
      </span>
    );
  }
  return (
    <span className="mvideo">
      <video
        ref={ref}
        // "#t=0.1" makes iOS paint the first frame instead of a black box before playback starts.
        src={poster || src.includes('#') ? src : `${src}#t=0.1`}
        poster={poster || undefined}
        muted={muted}
        loop
        playsInline
        preload="metadata"
        controls={!muted}
      />
      <button
        type="button"
        className="mvideo-sound"
        onClick={() => {
          const v = ref.current;
          if (!v) return;
          v.muted = !muted;
          setMuted(!muted);
          if (v.paused) v.play().catch(() => {});
        }}
        aria-label={muted ? 'Turn sound on' : 'Mute'}
      >
        <Icon name={muted ? 'mute' : 'volume'} size={18} />
        <span>{muted ? 'Tap for sound' : 'Sound on'}</span>
      </button>
    </span>
  );
}

export function SaveButton({ item }: { item: { key: string; kind: string; title: string; url: string; image?: string } }) {
  const { enabled, userId, isSaved, toggleSave } = useMember();
  const [hint, setHint] = useState(false);
  if (!enabled) return null;
  const saved = isSaved(item.key);
  return (
    <span className="save-wrap">
      <button
        type="button"
        className={cx('save-btn', saved && 'is-saved')}
        aria-pressed={saved}
        aria-label={saved ? 'Remove from saved' : 'Save for later'}
        title={saved ? 'Saved' : 'Save for later'}
        data-tour="save"
        onClick={() => {
          if (!userId) return setHint(true);
          void toggleSave({ item_key: item.key, kind: item.kind, title: item.title, url: item.url, image: item.image || '' });
        }}
      >
        <Icon name="heart" size={17} fill={saved ? 'currentColor' : 'none'} />
      </button>
      {hint && (
        <span className="save-hint" role="status">
          <Link href="/account">Sign in</Link> to save
        </span>
      )}
    </span>
  );
}

export function DownloadButton({ url, name }: { url: string; name: string }) {
  const { enabled, userId } = useMember();
  if (!enabled || !isFile(url)) return null;
  if (!userId) {
    return (
      <Link href="/account" className="chip-link" title="Create a free account to download">
        <Icon name="lock" size={14} /> Sign in to download
      </Link>
    );
  }
  return (
    <a className="chip-link" href={url} download={name}>
      <Icon name="download" size={14} /> Download
    </a>
  );
}

export function VideoGrid({ videos }: { videos: VideoItem[] }) {
  const [playing, setPlaying] = useState<VideoItem | null>(null);
  return (
    <>
      <div className="video-grid">
        {videos.map((v) => {
          const yt = youtubeEmbed(v.src);
          const ytId = yt.split('/').pop();
          const thumb = v.poster?.src || (ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : '');
          return (
            <article key={v.id} className="video-card" data-reveal="">
              {playing?.id === v.id ? (
                // Plays right here in the card (one at a time); no pop-up.
                <div className="video-thumb video-inline">
                  {yt ? (
                    <iframe
                      src={`${yt}?autoplay=1&playsinline=1&rel=0`}
                      title={v.title}
                      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                      allowFullScreen
                    />
                  ) : (
                    <video src={v.src} poster={v.poster?.src || undefined} controls autoPlay playsInline />
                  )}
                </div>
              ) : (
              <button type="button" className="video-thumb" onClick={() => setPlaying(v)} aria-label={`Play ${v.title}`}>
                {thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={thumb} alt="" loading="lazy" />
                ) : (
                  <video src={`${v.src}#t=1`} muted preload="metadata" playsInline />
                )}
                <span className="video-play">
                  <Icon name="play" size={22} />
                </span>
              </button>
              )}
              <div className="video-body">
                <h3>{v.title}</h3>
                <p className="small muted">{[v.speaker, v.date && formatDate(v.date)].filter(Boolean).join(' · ')}</p>
                {v.description && <p className="small">{v.description}</p>}
                <div className="video-actions">
                  <SaveButton item={{ key: `video:${v.id}`, kind: 'video', title: v.title, url: v.src, image: thumb }} />
                  {v.downloadable && <DownloadButton url={v.src} name={v.title} />}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}

/* ---------- YouTube channel ---------- */

export type YtVideo = { id: string; title: string; published: string };

export function YoutubePlayer({ videos, channelUrl }: { videos: YtVideo[]; channelUrl: string }) {
  const [current, setCurrent] = useState(videos[0]);
  const [start, setStart] = useState(false);
  if (!current) return null;
  return (
    <div className="yt">
      <div className="yt-stage">
        {start ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${current.id}?autoplay=1&playsinline=1&rel=0`}
            title={current.title}
            allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
          />
        ) : (
          <button type="button" className="yt-cover" onClick={() => setStart(true)} aria-label={`Play ${current.title}`}>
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
            <SaveButton item={{ key: `yt:${current.id}`, kind: 'youtube', title: current.title, url: `https://www.youtube.com/watch?v=${current.id}`, image: `https://i.ytimg.com/vi/${current.id}/mqdefault.jpg` }} />
          </span>
        </div>
      </div>
      <ol className="yt-list">
        {videos.map((v) => (
          <li key={v.id}>
            <button
              type="button"
              className={cx('yt-item', v.id === current.id && 'is-active')}
              onClick={() => {
                setCurrent(v);
                setStart(true);
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`} alt="" loading="lazy" />
              <span>
                <b>{v.title}</b>
                <small>{v.published ? new Date(v.published).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''}</small>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ---------- Rhapsody reader ---------- */

/** The official logos (Rhapsody of Realities and the Pastor Chris Digital Library). */
export const RHAPSODY_LOGO = '/images/rhapsody-logo.webp';
export const PCDL_LOGO = '/images/pcdl-logo.png';

/** A small link above a reader, for anyone who prefers it in its own tab. */
function NewTab({ href }: { href: string }) {
  return (
    <a className="reader-newtab" href={href} target="_blank" rel="noopener noreferrer">
      <Icon name="external" size={13} /> Open in new tab
    </a>
  );
}

/** The logo inside a gold or ghost button. */
function BtnLogo({ src, kind }: { src: string; kind: 'rhapsody' | 'pcdl' }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" className={cx('btn-logo', `btn-logo-${kind}`)} width={22} height={22} />;
}

export function RhapsodyReader({
  readUrl,
  siteUrl,
  label,
  button,
  buttonClass = 'btn btn-gold',
}: {
  readUrl: string;
  siteUrl: string;
  /** Kept for older callers: the official logo is always used. */
  logo?: string;
  label: string;
  /** Show a plain button with this text instead of the card. */
  button?: string;
  buttonClass?: string;
}) {
  const [open, setOpen] = useState(false);
  const src = readUrl || siteUrl;
  return (
    <>
      {button ? (
        <button type="button" className={buttonClass} onClick={() => setOpen(true)}>
          <BtnLogo src={RHAPSODY_LOGO} kind="rhapsody" />
          <span>{button}</span>
        </button>
      ) : (
        <button type="button" className="ql-card ql-rhapsody" onClick={() => setOpen(true)}>
          <span className="ql-logo ql-logo-rhapsody">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={RHAPSODY_LOGO} alt="Rhapsody of Realities" />
          </span>
          <span className="ql-text">
            <b>{label}</b>
            <small>Today’s devotional, read it right here</small>
          </span>
          <Icon name="arrow" size={18} className="ql-arrow" />
        </button>
      )}
      {open && (
        <SiteModal title="Rhapsody of Realities" onClose={() => setOpen(false)}>
          <NewTab href={src} />
          <div className="reader">
            <p className="muted reader-wait">Opening today’s devotional…</p>
            <iframe src={src} title="Rhapsody of Realities" referrerPolicy="no-referrer" />
          </div>
          <p className="small muted reader-foot">Not showing? Check your connection and open it again in a moment.</p>
        </SiteModal>
      )}
    </>
  );
}

/** The Pastor Chris Digital Library, opened inside the site (as a card, or as a button). */
export function PcdlCard({ url, button, buttonClass = 'btn btn-ghost' }: { url: string; logo?: string; button?: string; buttonClass?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {button ? (
        <button type="button" className={buttonClass} onClick={() => setOpen(true)}>
          <BtnLogo src={PCDL_LOGO} kind="pcdl" />
          <span>{button}</span>
        </button>
      ) : (
        <button type="button" className="ql-card ql-pcdl" onClick={() => setOpen(true)}>
          <span className="ql-logo ql-logo-pcdl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={PCDL_LOGO} alt="Pastor Chris Digital Library" />
          </span>
          <span className="ql-text">
            <b>Pastor Chris Digital Library</b>
            <small>Messages, books and teachings, right here</small>
          </span>
          <Icon name="arrow" size={18} className="ql-arrow" />
        </button>
      )}
      {open && (
        <SiteModal title="Pastor Chris Digital Library" onClose={() => setOpen(false)}>
          <NewTab href={url} />
          <div className="reader">
            <p className="muted reader-wait">Opening the library…</p>
            <iframe src={url} title="Pastor Chris Digital Library" referrerPolicy="no-referrer" />
          </div>
        </SiteModal>
      )}
    </>
  );
}
