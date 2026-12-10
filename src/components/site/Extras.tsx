// Sections added with member accounts: leaders, Rhapsody/PCDL/YouTube buttons, the video library,
// the YouTube channel and the attendance register.

import type * as T from '@/lib/types';
import { cx, whatsappLink } from '@/lib/util';
import { SectionHead, SmartLink } from './ui';
import { Icon } from './icons';
import { AttendPanel } from './Church';
import { RhapsodyReader, Typewriter, VideoGrid, YoutubePlayer, type YtVideo } from './ExtrasClient';
import { nextGathering, DAYS, formatTime } from '@/lib/schedule';

export { Typewriter };

type Ctx = { content: T.SiteContent; preview: boolean; today: string };

function Section({ b, className, children }: { b: T.Block; className?: string; children: React.ReactNode }) {
  return (
    <section id={b.anchor || undefined} className={cx('section', className)} data-block={b.type}>
      {children}
    </section>
  );
}

/* ---------- leaders ---------- */

function Portrait({ l, size }: { l: T.Leader; size: 'lg' | 'md' | 'sm' }) {
  const wa = /^https?:/.test(l.contact) ? l.contact : whatsappLink(l.contact);
  return (
    <figure className={cx('leader', `leader-${size}`)} data-reveal="">
      <span className="leader-photo">
        {l.photo?.src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={l.photo.src} alt={l.photo.alt || l.name} loading="lazy" />
        ) : (
          <span className="leader-initial" aria-hidden="true">
            {(l.name || '?').trim().slice(0, 1)}
          </span>
        )}
      </span>
      <figcaption>
        <small>{l.title}</small>
        <b>{l.name}</b>
        {l.bio && size !== 'sm' && <span className="muted">{l.bio}</span>}
        {wa && size !== 'lg' && (
          <a className="chip-link" href={wa} target="_blank" rel="noopener noreferrer">
            <Icon name="whatsapp" size={14} /> Message
          </a>
        )}
      </figcaption>
    </figure>
  );
}

export function LeadersView({ b, ctx }: { b: T.LeadersBlock; ctx: Ctx }) {
  const all = ctx.content.leaders.filter((l) => !l.hidden && l.name);
  const pastor = all.filter((l) => l.group === 'pastor');
  const vice = all.filter((l) => l.group === 'vice');
  const others = all.filter((l) => l.group === 'department' || l.group === 'other');
  if (!pastor.length && !vice.length && (b.layout === 'feature' || !others.length)) return null;

  if (b.layout === 'feature') {
    const p = pastor[0] || vice[0];
    return (
      <Section b={b} className="leaders-feature">
        <div className="wrap leaders-feature-grid">
          <Portrait l={p} size="lg" />
          <div className="leaders-feature-copy">
            {b.eyebrow && <span className="eyebrow" data-reveal="">{b.eyebrow}</span>}
            <h2 className="h2" data-reveal="">
              {b.heading || p.title}
            </h2>
            <p className="leaders-name" data-reveal="">
              {p.name}
              <span>{p.title}</span>
            </p>
            {(b.intro || p.bio) && (
              <p className="intro" data-reveal="">
                {b.intro || p.bio}
              </p>
            )}
            {pastor[0] && vice[0] && (
              <div className="leaders-vice" data-reveal="">
                <Portrait l={vice[0]} size="sm" />
              </div>
            )}
            <SmartLink href="/about#leaders" className="btn btn-text">
              <span>Meet all our leaders</span>
              <Icon name="arrow" size={16} />
            </SmartLink>
          </div>
        </div>
      </Section>
    );
  }

  return (
    <Section b={{ ...b, anchor: b.anchor || 'leaders' }} className="leaders-full">
      <div className="wrap">
        <SectionHead eyebrow={b.eyebrow} heading={b.heading} intro={b.intro} />
        <div className="leaders-top">
          {[...pastor, ...vice].map((l) => (
            <Portrait key={l.id} l={l} size="md" />
          ))}
        </div>
        {others.length > 0 && (
          <>
            <h3 className="leaders-sub" data-reveal="">
              Department leaders
            </h3>
            <div className="leaders-grid">
              {others.map((l) => (
                <Portrait key={l.id} l={l} size="sm" />
              ))}
            </div>
          </>
        )}
      </div>
    </Section>
  );
}

/* ---------- Rhapsody, PCDL, YouTube ---------- */

export function QuickLinks({ b, ctx }: { b: T.QuickLinksBlock; ctx: Ctx }) {
  const L = ctx.content.settings.links;
  return (
    <Section b={b} className="quicklinks">
      <div className="wrap">
        <SectionHead heading={b.heading} intro={b.intro} />
        <div className="ql-grid" data-reveal="">
          {b.showRhapsody && (L.rhapsodyReadUrl || L.rhapsodyUrl) && (
            <RhapsodyReader readUrl={L.rhapsodyReadUrl} siteUrl={L.rhapsodyUrl} logo={L.rhapsodyLogo.src} label="Rhapsody of Realities" />
          )}
          {b.showPcdl && L.pcdlUrl && (
            <a className="ql-card ql-pcdl" href={L.pcdlUrl} target="_blank" rel="noopener noreferrer">
              <span className="ql-logo">
                {L.pcdlLogo.src ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={L.pcdlLogo.src} alt="Pastor Chris Digital Library" />
                ) : (
                  <span className="ql-mono">PCDL</span>
                )}
              </span>
              <span className="ql-text">
                <b>Pastor Chris Digital Library</b>
                <small>Messages, books and teachings</small>
              </span>
              <Icon name="external" size={18} className="ql-arrow" />
            </a>
          )}
          {b.showYoutube && L.youtubeUrl && (
            <a className="ql-card ql-youtube" href={L.youtubeUrl} target="_blank" rel="noopener noreferrer">
              <span className="ql-logo ql-logo-yt">
                <Icon name="youtube" size={34} />
              </span>
              <span className="ql-text">
                <b>Watch Pastor Chris</b>
                <small>On YouTube</small>
              </span>
              <Icon name="external" size={18} className="ql-arrow" />
            </a>
          )}
        </div>
      </div>
    </Section>
  );
}

/* ---------- video library ---------- */

export function VideoLibrary({ b, ctx }: { b: T.VideoLibraryBlock; ctx: Ctx }) {
  const list = ctx.content.videos
    .filter((v) => !v.hidden && v.src && (b.category === 'all' || v.category === b.category))
    .sort((x, y) => (y.date || '').localeCompare(x.date || ''))
    .slice(0, Math.max(1, b.limit || 12));
  if (!list.length) return null;
  return (
    <Section b={b}>
      <div className="wrap">
        <SectionHead heading={b.heading} intro={b.intro} />
        <VideoGrid videos={list} />
      </div>
    </Section>
  );
}

/* ---------- YouTube channel ---------- */

const decode = (s: string) =>
  s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

async function channelId(channel: string): Promise<string> {
  const c = channel.trim();
  if (/^UC[\w-]{22}$/.test(c)) return c;
  const handle = c.replace(/^https?:\/\/(www\.)?youtube\.com\//, '').replace(/^@?/, '@').split(/[/?]/)[0];
  try {
    const res = await fetch(`https://www.youtube.com/${encodeURIComponent(handle)}`, { next: { revalidate: 86400 } });
    const html = await res.text();
    return html.match(/"externalId":"(UC[\w-]{22})"/)?.[1] || '';
  } catch {
    return '';
  }
}

async function latestVideos(channel: string): Promise<YtVideo[]> {
  const id = await channelId(channel);
  if (!id) return [];
  try {
    const res = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`, { next: { revalidate: 3600 } });
    if (!res.ok) return [];
    const xml = await res.text();
    return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)]
      .map((m) => ({
        id: m[1].match(/<yt:videoId>([^<]+)</)?.[1] || '',
        title: decode(m[1].match(/<title>([^<]*)</)?.[1] || ''),
        published: m[1].match(/<published>([^<]+)</)?.[1] || '',
      }))
      .filter((v) => v.id);
  } catch {
    return [];
  }
}

export async function YoutubeChannel({ b, ctx }: { b: T.YoutubeChannelBlock; ctx: Ctx }) {
  const channel = b.channel || ctx.content.settings.links.youtubeChannel;
  if (!channel) return null;
  const videos = (await latestVideos(channel)).slice(0, Math.max(1, Math.min(15, b.limit || 12)));
  const url = ctx.content.settings.links.youtubeUrl || 'https://www.youtube.com/@WatchPastorChris';
  return (
    <Section b={b}>
      <div className="wrap">
        <SectionHead heading={b.heading} intro={b.intro}>
          <a className="btn btn-soft" href={url} target="_blank" rel="noopener noreferrer">
            <Icon name="youtube" size={18} />
            <span>Subscribe</span>
          </a>
        </SectionHead>
        {videos.length ? (
          <YoutubePlayer videos={videos} channelUrl={url} />
        ) : (
          <div className="empty">
            <p>Watch the latest on YouTube.</p>
            <a className="btn btn-gold" href={url} target="_blank" rel="noopener noreferrer">
              <span>Open the channel</span>
            </a>
          </div>
        )}
      </div>
    </Section>
  );
}

/* ---------- attendance ---------- */

export function AttendBlock({ b, ctx }: { b: T.AttendBlock; ctx: Ctx }) {
  const s = ctx.content.settings;
  const next = nextGathering(ctx.content.gatherings, s.timeZone, new Date());
  const nextLabel = next ? `${next.gathering.name}, ${DAYS[next.gathering.day]} ${formatTime(next.gathering.time)}` : '';
  return (
    <Section b={b} className="attend-section">
      <div className="wrap narrow">
        <div className="attend-card" data-reveal="">
          <span className="attend-glyph">
            <Icon name="check" size={28} />
          </span>
          <AttendPanel heading={b.heading} text={b.text} consentText={s.members.consentText} nextLabel={nextLabel} />
        </div>
      </div>
    </Section>
  );
}
