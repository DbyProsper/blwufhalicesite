// One component per section type. Pages are just ordered lists of these, edited in /admin.

import type { ReactNode } from 'react';
import type * as T from '@/lib/types';
import { renderMarkdown } from '@/lib/markdown';
import { sortByWeek } from '@/lib/schedule';
import { cx, formatDate, latestMessage, whatsappLink, youtubeEmbed } from '@/lib/util';
import { Btn, Eyebrow, Heading, Img, SectionHead, SmartLink, vars } from './ui';
import { Icon, SocialMark } from './icons';
import { Countdown, GatheringCards, NextUpPill } from './Live';
import { Gallery } from './Gallery';
import { ContactForm, PrayerForm } from './Forms';
import { CellFinder } from './CellFinder';
import { AttendNow, EventRegister } from './Church';
import { AttendBlock, LeadersView, QuickLinks, Typewriter, VideoLibrary, YoutubeChannel } from './Extras';
import { RHAPSODY_LOGO, RhapsodyReader } from './ExtrasClient';
import { NewHereFlow } from './NewHere';
import { NewOnly, WelcomeBack } from './NewOnly';
import { isNewHereLink } from '@/lib/util';
import { MinistryJoin } from './DeptHeads';
import { PublicDeptPosts } from './DeptPosts';
import { ShaderOrbs } from './ShaderOrbs';

export type Ctx = { content: T.SiteContent; preview: boolean; today: string };

function Section({ b, className, children, tight }: { b: T.Block; className?: string; children: ReactNode; tight?: boolean }) {
  return (
    <section id={b.anchor || undefined} className={cx('section', tight && 'section-tight', className)} data-block={b.type}>
      {children}
    </section>
  );
}

function Md({ md, className }: { md: string; className?: string }) {
  if (!md) return null;
  return <div className={cx('prose', className)} data-reveal="" dangerouslySetInnerHTML={{ __html: renderMarkdown(md) }} />;
}

function Marquee({ words, style = 'bold', reverse }: { words: string[]; style?: 'serif' | 'bold'; reverse?: boolean }) {
  const list = words.filter(Boolean);
  if (!list.length) return null;
  const row = (hidden: boolean) => (
    <div className="marquee-row" aria-hidden={hidden || undefined}>
      {list.map((w, i) => (
        <span key={i} className="marquee-item">
          {w}
          <Icon name="sparkle" size={18} className="marquee-star" />
        </span>
      ))}
    </div>
  );
  return (
    <div className={cx('marquee', `marquee-${style}`, reverse && 'marquee-reverse')}>
      <div className="marquee-track">
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}

/* ---------- hero & headers ---------- */

function Hero({ b, ctx }: { b: T.HeroBlock; ctx: Ctx }) {
  const s = ctx.content.settings;
  const gatherings = ctx.content.gatherings;
  const visible = gatherings.filter((g) => !g.hidden).length;
  return (
    <section id={b.anchor || undefined} className="hero" data-block="hero">
      {s.theme.heroBackground === 'webgl' && (
        <ShaderOrbs
          colors={[s.theme.colors.violet, s.theme.colors.teal, s.theme.colors.magenta, s.theme.colors.gold]}
          speed={s.theme.orbSpeed}
          intensity={s.theme.orbIntensity}
        />
      )}
      <div className="wrap hero-grid">
        <div className="hero-copy">
          {b.eyebrowMode === 'next' && <NextUpPill gatherings={gatherings} timeZone={s.timeZone} />}
          {b.eyebrowMode === 'custom' && b.eyebrow && (
            <span className="pill" data-reveal="">
              <span className="dot" aria-hidden="true" />
              {b.eyebrow}
            </span>
          )}
          {b.typewriter ? (
            <Typewriter text={b.heading} highlight={b.highlight} className="display" />
          ) : (
            <Heading as="h1" text={b.heading} highlight={b.highlight} className="display" />
          )}
          {b.text && (
            <p className="lead" data-reveal="" style={vars({ '--d': '250ms' })}>
              {b.text}
            </p>
          )}
          <div className="btn-row" data-reveal="" style={vars({ '--d': '350ms' })}>
            <Btn link={b.primary} variant="gold" />
            <Btn link={b.secondary} variant="ghost" />
          </div>
          {b.showCountdown && (
            <Countdown gatherings={gatherings} timeZone={s.timeZone} note={b.countdownVenueNote} campus={s.campus} />
          )}
        </div>
        {b.image?.src && (
          <div className="hero-media" data-reveal="" style={vars({ '--d': '200ms' })}>
            <div className="hero-photo-wrap" data-parallax="-0.06">
              <Img img={b.image} priority className="hero-photo" />
            </div>
            <div className="float-chip chip-crest">
              {s.logo?.src && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={s.logo.src} alt="" width={44} height={44} />
              )}
              <span>
                <b>{s.shortName}</b>
                <small>{s.zone}</small>
              </span>
            </div>
            {visible > 0 && (
              <div className="float-chip chip-count">
                <b>{visible}×</b>
                <small>gatherings
                  <br />
                  every week
                </small>
              </div>
            )}
          </div>
        )}
      </div>
      <Marquee words={b.marquee} />
    </section>
  );
}

function PageHeader({ b }: { b: T.PageHeaderBlock }) {
  return (
    <section id={b.anchor || undefined} className={cx('page-header', b.image?.src && 'has-image')} data-block="pageHeader">
      <div className="wrap">
        {b.eyebrow && (
          <span className="pill" data-reveal="">
            <span className="dot" aria-hidden="true" />
            {b.eyebrow}
          </span>
        )}
        <Heading as="h1" text={b.heading} highlight={b.highlight} className="display display-sm" />
        {b.text && (
          <p className="lead" data-reveal="" style={vars({ '--d': '200ms' })}>
            {b.text}
          </p>
        )}
        {b.image?.src && (
          <div className="page-header-media" data-reveal="" style={vars({ '--d': '250ms' })}>
            <div data-parallax="-0.05">
              <Img img={b.image} priority />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/* ---------- gatherings, pillars, messages ---------- */

function Gatherings({ b, ctx }: { b: T.GatheringsBlock; ctx: Ctx }) {
  const s = ctx.content.settings;
  const list = sortByWeek(ctx.content.gatherings.filter((g) => !g.hidden));
  if (!list.length) return null;
  return (
    <Section b={b}>
      <div className="wrap">
        <SectionHead heading={b.heading} intro={b.intro}>
          {b.showAddAll && (
            <a className="btn btn-soft" href="/api/ics?g=all">
              <Icon name="calendar" size={18} />
              <span>Add all to calendar</span>
            </a>
          )}
        </SectionHead>
        <GatheringCards gatherings={list} timeZone={s.timeZone} showVenue={b.showVenue} campus={s.campus} consentText={s.members.consentText} />
      </div>
    </Section>
  );
}

function Pillars({ b }: { b: T.PillarsBlock }) {
  return (
    <Section b={b} className="pillars">
      <div className="wrap pillars-grid">
        <div className="pillars-intro">
          <Eyebrow>{b.eyebrow}</Eyebrow>
          <Heading text={b.heading} highlight={b.highlight} className="h2" />
          {b.text && (
            <p className="intro" data-reveal="">
              {b.text}
            </p>
          )}
          <div data-reveal="">
            <Btn link={b.link} variant="text" />
          </div>
        </div>
        <ol className="pillars-list">
          {b.items.map((it, i) => (
            <li key={it.id} className="pillar" data-reveal="">
              <span className="pillar-num">{String(i + 1).padStart(2, '0')}</span>
              <div>
                <h3>{it.title}</h3>
                {it.text && <p>{it.text}</p>}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </Section>
  );
}

function MessageFeature({ b, ctx }: { b: T.MessageBlock; ctx: Ctx }) {
  const m = latestMessage(ctx.content);
  if (!m) return null;
  return (
    <Section b={b} className="message">
      <div className="wrap">
        <article className="message-card" data-reveal="">
          <div className="message-media">
            <div data-parallax="-0.04">
              <Img img={m.image} />
            </div>
            {m.date && <span className="message-date">{formatDate(m.date, { weekday: 'long', day: 'numeric', month: 'long' })}</span>}
          </div>
          <div className="message-body">
            <Eyebrow>{b.eyebrow}</Eyebrow>
            <h2 className="h3" data-reveal="">
              {m.title || 'Sunday message'}
            </h2>
            {m.minister && <p className="muted message-by">{m.minister}</p>}
            {m.scriptureText && (
              <blockquote className="quote" data-reveal="">
                <p>“{m.scriptureText.replace(/^[“"]|[”"]$/g, '')}”</p>
                {m.scriptureRef && <cite>{m.scriptureRef}</cite>}
              </blockquote>
            )}
            {m.summary && <p className="message-summary">{m.summary}</p>}
            <div className="btn-row">
              {m.mediaUrl && (
                // A YouTube message plays in the Watch section here, not on YouTube.
                <SmartLink
                  href={
                    youtubeEmbed(m.mediaUrl)
                      ? `/media?v=${youtubeEmbed(m.mediaUrl).split('/').pop()}&t=${encodeURIComponent(m.title || 'Sunday message')}#watch`
                      : m.mediaUrl
                  }
                  className="btn btn-gold"
                >
                  <Icon name="play" size={16} />
                  <span>{b.primaryLabel || 'Listen to the message'}</span>
                </SmartLink>
              )}
              {b.rhapsodyUrl && (
                <RhapsodyReader
                  readUrl={ctx.content.settings.links.rhapsodyReadUrl}
                  siteUrl={b.rhapsodyUrl}
                  label="Rhapsody of Realities"
                  button={b.rhapsodyLabel || "Today's Rhapsody of Realities"}
                  buttonClass="btn btn-ghost"
                />
              )}
            </div>
          </div>
        </article>
      </div>
    </Section>
  );
}

function MessageArchive({ b, ctx }: { b: T.MessageArchiveBlock; ctx: Ctx }) {
  const all = [...ctx.content.messages].sort((x, y) => (y.date || '').localeCompare(x.date || ''));
  const list = all.slice(1, 1 + Math.max(1, b.limit || 24));
  if (!list.length) return null;
  return (
    <Section b={b}>
      <div className="wrap">
        <SectionHead heading={b.heading} intro={b.intro} />
        <div className="archive-grid">
          {list.map((m, i) => (
            <article key={m.id} className="archive-card" data-reveal="" style={vars({ '--d': `${(i % 3) * 80}ms` })}>
              <Img img={m.image} />
              <div className="archive-body">
                <span className="muted small">{formatDate(m.date)}</span>
                <h3>{m.title || m.scriptureRef || 'Sunday message'}</h3>
                {m.title && m.scriptureRef && <p className="small accent-text">{m.scriptureRef}</p>}
                {m.minister && <p className="muted small">{m.minister}</p>}
                {m.mediaUrl && (
                  <SmartLink href={m.mediaUrl} className="chip-link">
                    <Icon name="play" size={14} /> Listen
                  </SmartLink>
                )}
              </div>
            </article>
          ))}
        </div>
      </div>
    </Section>
  );
}

/* ---------- gallery & events ---------- */

function GalleryBlock({ b }: { b: T.GalleryBlock }) {
  const images = b.images.filter((i) => i.src || i.video);
  if (!images.length) return null;
  return (
    <section id={b.anchor || undefined} className={cx('section', 'gallery', `gallery-${b.layout}`)} data-block="gallery">
      {(b.heading || b.intro) && (
        <div className="wrap">
          <SectionHead heading={b.heading} intro={b.intro} />
        </div>
      )}
      <Gallery layout={b.layout} images={images} />
    </section>
  );
}

function Events({ b, ctx }: { b: T.EventsBlock; ctx: Ctx }) {
  const all = ctx.content.events.filter((e) => !e.hidden && e.title);
  const upcoming = all.filter((e) => !e.date || (e.endDate || e.date) >= ctx.today);
  const list = (b.show === 'upcoming' ? upcoming : all)
    .sort((x, y) => Number(y.featured) - Number(x.featured) || (x.date || '9999').localeCompare(y.date || '9999'))
    .slice(0, Math.max(1, b.limit || 6));
  const ig = ctx.content.settings.socials.find((s) => s.platform === 'instagram' && s.url);
  return (
    <Section b={b}>
      <div className="wrap">
        <SectionHead heading={b.heading} intro={b.intro} />
        {!list.length ? (
          <div className="empty" data-reveal="">
            <p>No events announced right now.</p>
            {ig && (
              <SmartLink href={ig.url} className="btn btn-soft">
                <Icon name="instagram" size={18} />
                <span>Follow {ig.label || 'us'} for updates</span>
              </SmartLink>
            )}
          </div>
        ) : (
          <div className="event-grid">
            {list.map((e, i) => {
              const d = e.date ? new Date(`${e.date}T12:00:00Z`) : null;
              return (
                <article key={e.id} className={cx('event-card', e.featured && i === 0 && 'is-featured')} data-reveal="">
                  <div className="event-media">
                    <Img img={e.image} />
                    <div className="event-date">
                      {d ? (
                        <>
                          <b>{d.getUTCDate()}</b>
                          <span>{d.toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' })}</span>
                        </>
                      ) : (
                        <span className="tba">Date TBA</span>
                      )}
                    </div>
                  </div>
                  <div className="event-body">
                    <h3>{e.title}</h3>
                    <p className="event-meta">
                      {e.date && (
                        <span>
                          <Icon name="calendar" size={15} />
                          {formatDate(e.date, { weekday: 'short', day: 'numeric', month: 'long' })}
                          {e.endDate && e.endDate !== e.date ? ` – ${formatDate(e.endDate, { day: 'numeric', month: 'long' })}` : ''}
                        </span>
                      )}
                      {e.time && (
                        <span>
                          <Icon name="clock" size={15} />
                          {e.time}
                        </span>
                      )}
                      {e.venue && (
                        <span>
                          <Icon name="pin" size={15} />
                          {e.venue}
                        </span>
                      )}
                    </p>
                    {e.description && <p className="event-desc">{e.description}</p>}
                    <div className="event-actions">
                      <AttendNow id={e.id} consentText={ctx.content.settings.members.consentText} />
                      <EventRegister e={e} consentText={ctx.content.settings.members.consentText} today={ctx.today} />
                      {e.link && (
                        <Btn
                          link={{ label: e.registration?.enabled ? 'More info' : e.linkLabel || 'Find out more', href: e.link }}
                          variant={e.registration?.enabled ? 'ghost' : 'gold'}
                          className="btn-sm"
                        />
                      )}
                      {e.date && (
                        <a className="chip-link" href={`/api/ics?event=${encodeURIComponent(e.id)}`}>
                          <Icon name="calendar" size={15} /> Add to calendar
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        <PublicDeptPosts heading="From our departments" consentText={ctx.content.settings.members.consentText} />
      </div>
    </Section>
  );
}

/* ---------- people & forms ---------- */

function NewHere({ b, ctx }: { b: T.NewHereBlock; ctx: Ctx }) {
  const s = ctx.content.settings;
  return (
    <NewOnly fallback={<WelcomeBack />}>
    <Section b={b} className="newhere">
      <div className="wrap">
        <NewHereFlow
          heading={b.heading}
          highlight={b.highlight}
          steps={b.steps}
          gatherings={sortByWeek(ctx.content.gatherings.filter((g) => !g.hidden))}
          consentText={s.forms.consentText}
          success={s.forms.visitSuccess}
          buttonLabel={b.buttonLabel}
          whatsapp={whatsappLink(s.contact.whatsapp, s.contact.whatsappMessage)}
          showForm={b.showForm}
        />
      </div>
    </Section>
    </NewOnly>
  );
}
function Prayer({ b, ctx }: { b: T.PrayerBlock; ctx: Ctx }) {
  const s = ctx.content.settings;
  return (
    <Section b={b}>
      <div className="wrap">
        <div className="prayer-card" data-reveal="">
          <div className="prayer-copy">
            <span className="prayer-icon">
              <Icon name="heart" size={26} />
            </span>
            <Heading text={b.heading} className="h3" />
            {b.text && <p className="muted">{b.text}</p>}
          </div>
          <PrayerForm consentText={s.forms.consentText} success={s.forms.prayerSuccess} buttonLabel={b.buttonLabel} />
        </div>
      </div>
    </Section>
  );
}

/** The register department a ministry card belongs to: chosen in the admin, or worked out from its name. */
function guessDept(m: T.Ministry): string {
  if (m.dept) return m.dept;
  const n = m.name.toLowerCase();
  if (/usher/.test(n)) return 'ushers';
  if (/tech|media|sound|camera|stream/.test(n)) return 'technical';
  if (/sing|choir|music|praise|worship/.test(n)) return 'singers';
  if (/pray|intercess/.test(n)) return 'prayer';
  if (/outreach|evangel|soul/.test(n)) return 'outreach';
  if (/hospital|welcome|greet/.test(n)) return 'hospitality';
  return '';
}

function Ministries({ b, ctx }: { b: T.MinistriesBlock; ctx: Ctx }) {
  const list = ctx.content.ministries.filter((m) => m.name);
  if (!list.length) return null;
  const s = ctx.content.settings;
  return (
    <Section b={b}>
      <div className="wrap">
        <SectionHead heading={b.heading} intro={b.intro} />
        <div className="ministry-grid">
          {list.map((m, i) => {
            const link = /^https?:/.test(m.contact)
              ? m.contact
              : whatsappLink(m.contact, `Hi! I'd like to join ${m.name}.`) ||
                whatsappLink(s.contact.whatsapp, `Hi! I'd like to join ${m.name}.`);
            return (
              <article key={m.id} className={cx('ministry-card', `accent-${['teal', 'gold', 'violet', 'magenta'][i % 4]}`)} data-reveal="">
                {m.image?.src ? <Img img={m.image} /> : <span className="ministry-glyph">{m.name.slice(0, 1)}</span>}
                <h3>{m.name}</h3>
                <p>{m.description || 'Ask us how to join this team.'}</p>
                {guessDept(m) ? (
                  <MinistryJoin dept={guessDept(m)} team={m.name} fallbackLink={link} />
                ) : (
                  <>
                    {m.leader && <p className="muted small">Led by {m.leader}</p>}
                    {link && (
                      <a className="chip-link" href={link} target="_blank" rel="noopener noreferrer">
                        <Icon name="whatsapp" size={15} /> I want to join
                      </a>
                    )}
                  </>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </Section>
  );
}

function Cells({ b, ctx }: { b: T.CellsBlock; ctx: Ctx }) {
  const s = ctx.content.settings;
  return (
    <Section b={b}>
      <div className="wrap">
        <SectionHead heading={b.heading} intro={b.intro} />
        <CellFinder
          cells={ctx.content.cells.filter((c) => c.name)}
          placeholder={b.searchPlaceholder}
          whatsapp={s.contact.whatsapp}
          whatsappMessage={s.contact.whatsappMessage}
        />
      </div>
    </Section>
  );
}

function Contact({ b, ctx }: { b: T.ContactBlock; ctx: Ctx }) {
  const s = ctx.content.settings;
  const c = s.contact;
  const wa = whatsappLink(c.whatsapp, c.whatsappMessage);
  const rows: { icon: Parameters<typeof Icon>[0]['name']; label: string; value: string; href: string }[] = [];
  if (wa) rows.push({ icon: 'whatsapp', label: 'WhatsApp', value: c.whatsapp, href: wa });
  if (c.email) rows.push({ icon: 'mail', label: 'Email', value: c.email, href: `mailto:${c.email}` });
  if (c.phone) rows.push({ icon: 'phone', label: 'Phone', value: c.phone, href: `tel:${c.phone.replace(/\s/g, '')}` });
  if (c.address) rows.push({ icon: 'pin', label: 'Where', value: c.address, href: '' });
  const socials = s.socials.filter((x) => x.url);
  return (
    <Section b={b}>
      <div className="wrap contact-grid">
        <div>
          <Heading text={b.heading} className="h2" />
          {b.text && (
            <p className="intro" data-reveal="">
              {b.text}
            </p>
          )}
          <ul className="contact-list" data-reveal="">
            {rows.map((r) => (
              <li key={r.label}>
                <span className="contact-icon">
                  <Icon name={r.icon} size={20} />
                </span>
                <span>
                  <small>{r.label}</small>
                  {r.href ? <SmartLink href={r.href}>{r.value}</SmartLink> : <span>{r.value}</span>}
                </span>
              </li>
            ))}
            {socials.map((x) => (
              <li key={x.id}>
                <span className="contact-icon">
                  <SocialMark platform={x.platform} size={20} kingschatLogo={s.links.kingschatLogo.src} />
                </span>
                <span>
                  <small>{x.platform === 'kingschat' ? 'KingsChat' : x.platform[0].toUpperCase() + x.platform.slice(1)}</small>
                  <SmartLink href={x.url}>{x.label || x.url}</SmartLink>
                </span>
              </li>
            ))}
          </ul>
          {b.showForm && (
            <div className="form-card" data-reveal="">
              <h3 className="form-title">Send us a message</h3>
              <ContactForm consentText={s.forms.consentText} success={s.forms.contactSuccess} />
            </div>
          )}
        </div>
        {b.showMap && c.mapEmbedUrl && (
          <div className="map-card" data-reveal="">
            <iframe
              src={c.mapEmbedUrl}
              title={`Map: ${c.address || s.university}`}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
            />
          </div>
        )}
      </div>
    </Section>
  );
}

/* ---------- general content ---------- */

function RichText({ b }: { b: T.RichTextBlock }) {
  return (
    <Section b={b}>
      <div className={cx('wrap', 'narrow', b.align === 'center' && 'center')}>
        <Eyebrow>{b.eyebrow}</Eyebrow>
        <Heading text={b.heading} className="h2" />
        <Md md={b.body} />
      </div>
    </Section>
  );
}

function ImageText({ b }: { b: T.ImageTextBlock }) {
  return (
    <Section b={b}>
      <div className={cx('wrap', 'split-grid', b.imageSide === 'left' && 'image-left')}>
        <div className="split-copy">
          <Eyebrow>{b.eyebrow}</Eyebrow>
          <Heading text={b.heading} className="h2" />
          <Md md={b.body} />
          <div data-reveal="">
            <Btn link={b.link} variant="ghost" />
          </div>
        </div>
        {b.image?.src && (
          <div className="split-media" data-reveal="">
            <div data-parallax="-0.05">
              <Img img={b.image} />
            </div>
          </div>
        )}
      </div>
    </Section>
  );
}

function Cta({ b }: { b: T.CtaBlock }) {
  // A call to action that only leads to "I'm new here" is for first-time visitors.
  const firstVisitOnly = isNewHereLink(b.primary?.href) && !(b.secondary?.label && b.secondary?.href);
  const panel = (
    <Section b={b}>
      <div className="wrap">
        <div className="cta-panel" data-reveal="">
          <span className="cta-orb" aria-hidden="true" />
          <Heading text={b.heading} className="h2" />
          {b.text && <p className="lead">{b.text}</p>}
          <div className="btn-row center">
            <Btn link={b.primary} variant="gold" />
            <Btn link={b.secondary} variant="ghost" />
          </div>
        </div>
      </div>
    </Section>
  );
  return firstVisitOnly ? <NewOnly>{panel}</NewOnly> : panel;
}

function Scripture({ b }: { b: T.ScriptureBlock }) {
  if (!b.text) return null;
  return (
    <Section b={b} className="scripture">
      <div className="wrap narrow center">
        <blockquote className="quote quote-xl" data-reveal="">
          <p>“{b.text.replace(/^[“"]|[”"]$/g, '')}”</p>
          {b.reference && <cite>{b.reference}</cite>}
        </blockquote>
        {b.note && (
          <p className="muted" data-reveal="">
            {b.note}
          </p>
        )}
      </div>
    </Section>
  );
}

function Rhapsody({ b, ctx }: { b: T.RhapsodyBlock; ctx: Ctx }) {
  const L = ctx.content.settings.links;
  return (
    <Section b={b}>
      <div className="wrap">
        <div className="rhapsody-card" data-reveal="">
          <div>
            <span className="rhapsody-icon rhapsody-icon-logo">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={RHAPSODY_LOGO} alt="Rhapsody of Realities" />
            </span>
            <Heading text={b.heading} className="h3" />
            {b.text && <p className="muted">{b.text}</p>}
            <RhapsodyReader
              button={b.buttonLabel || 'Read today’s devotional'}
              readUrl={L.rhapsodyReadUrl || b.url}
              siteUrl={L.rhapsodyUrl || b.url}
              label="Rhapsody of Realities"
            />
          </div>
          {b.image?.src && <Img img={b.image} className="rhapsody-img" />}
        </div>
      </div>
    </Section>
  );
}

function Video({ b }: { b: T.VideoBlock }) {
  const embed = youtubeEmbed(b.url);
  if (!b.url) return null;
  return (
    <Section b={b}>
      <div className="wrap narrow">
        <Heading text={b.heading} className="h2" />
        {embed ? (
          <div className="video" data-reveal="">
            <iframe
              src={embed}
              title={b.heading || 'Video'}
              loading="lazy"
              allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        ) : (
          <Btn link={{ label: 'Watch the video', href: b.url }} variant="gold" />
        )}
        {b.caption && <p className="muted small center">{b.caption}</p>}
      </div>
    </Section>
  );
}

function Faq({ b }: { b: T.FaqBlock }) {
  const items = b.items.filter((i) => i.q);
  if (!items.length) return null;
  return (
    <Section b={b}>
      <div className="wrap narrow">
        <Heading text={b.heading} className="h2" />
        <div className="faq">
          {items.map((it) => (
            <details key={it.id} className="faq-item" data-reveal="">
              <summary>
                <span>{it.q}</span>
                <span className="faq-plus" aria-hidden="true" />
              </summary>
              <Md md={it.a} />
            </details>
          ))}
        </div>
      </div>
    </Section>
  );
}

function Give({ b }: { b: T.GiveBlock }) {
  return (
    <Section b={b}>
      <div className="wrap narrow">
        <Heading text={b.heading} className="h2" />
        <Md md={b.body} />
        <div data-reveal="">
          <Btn link={b.button} variant="gold" />
        </div>
      </div>
    </Section>
  );
}

function MarqueeBlock({ b }: { b: T.MarqueeBlock }) {
  return (
    <section id={b.anchor || undefined} className="marquee-section" data-block="marquee">
      <Marquee words={b.words} style={b.style} reverse={b.reverse} />
    </section>
  );
}

export function BlockView({ b, ctx }: { b: T.Block; ctx: Ctx }) {
  switch (b.type) {
    case 'hero': return <Hero b={b} ctx={ctx} />;
    case 'pageHeader': return <PageHeader b={b} />;
    case 'gatherings': return <Gatherings b={b} ctx={ctx} />;
    case 'pillars': return <Pillars b={b} />;
    case 'message': return <MessageFeature b={b} ctx={ctx} />;
    case 'messageArchive': return <MessageArchive b={b} ctx={ctx} />;
    case 'gallery': return <GalleryBlock b={b} />;
    case 'events': return <Events b={b} ctx={ctx} />;
    case 'newHere': return <NewHere b={b} ctx={ctx} />;
    case 'prayer': return <Prayer b={b} ctx={ctx} />;
    case 'ministries': return <Ministries b={b} ctx={ctx} />;
    case 'cells': return <Cells b={b} ctx={ctx} />;
    case 'richText': return <RichText b={b} />;
    case 'imageText': return <ImageText b={b} />;
    case 'cta': return <Cta b={b} />;
    case 'marquee': return <MarqueeBlock b={b} />;
    case 'scripture': return <Scripture b={b} />;
    case 'rhapsody': return <Rhapsody b={b} ctx={ctx} />;
    case 'video': return <Video b={b} />;
    case 'faq': return <Faq b={b} />;
    case 'contact': return <Contact b={b} ctx={ctx} />;
    case 'give': return <Give b={b} />;
    case 'leaders': return <LeadersView b={b} ctx={ctx} />;
    case 'quickLinks': return <QuickLinks b={b} ctx={ctx} />;
    case 'videoLibrary': return <VideoLibrary b={b} ctx={ctx} />;
    case 'youtubeChannel': return <YoutubeChannel b={b} ctx={ctx} />;
    case 'attend': return <AttendBlock b={b} ctx={ctx} />;
    default: return null;
  }
}

export function PageView({ page, ctx }: { page: T.Page; ctx: Ctx }) {
  return (
    <>
      {page.blocks
        .filter((b) => !b.hidden)
        .map((b) =>
          ctx.preview ? (
            // Lets the admin screen scroll the preview to the section being edited.
            <div key={b.id} data-block-id={b.id} style={{ display: 'contents' }}>
              <BlockView b={b} ctx={ctx} />
            </div>
          ) : (
            <BlockView key={b.id} b={b} ctx={ctx} />
          ),
        )}
    </>
  );
}
