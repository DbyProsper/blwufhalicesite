import type { ReactNode } from 'react';
import type { SiteContent } from '@/lib/types';
import { themeScript } from '@/lib/render';
import { DAYS_SHORT, shortTime, sortByWeek } from '@/lib/schedule';
import { safeColor, whatsappLink } from '@/lib/util';
import { Effects } from './Effects';
import { Header } from './Header';
import { Icon, SocialMark } from './icons';
import { MemberProvider } from './Member';
import { SmartLink } from './ui';
import { NewOnly } from './NewOnly';
import { TourHost } from './Tour';
import { LiveAttend } from './Church';
import { isNewHereLink } from '@/lib/util';

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : 1));

export function SiteFrame({ content, preview, children }: { content: SiteContent; preview: boolean; children: ReactNode }) {
  const s = content.settings;
  const t = s.theme;
  const css = `:root{--gold:${safeColor(t.colors.gold, '#F2C14E')};--teal:${safeColor(t.colors.teal, '#22D3C5')};--violet:${safeColor(
    t.colors.violet,
    '#7C4DFF',
  )};--magenta:${safeColor(t.colors.magenta, '#E63E9B')};--orb-speed:${clamp(t.orbSpeed, 0.2, 3)};--orb-intensity:${clamp(t.orbIntensity, 0, 2)}}`;
  const intro = t.showIntro && !preview;

  return (
    <>
      <MemberProvider>
      <script dangerouslySetInnerHTML={{ __html: themeScript(t.defaultMode, t.allowToggle, intro) }} />
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <div className="orb-field" aria-hidden="true">
        <span className="orb orb-1" />
        <span className="orb orb-2" />
        <span className="orb orb-3" />
        <span className="orb orb-4" />
      </div>
      {intro && (
        <div className="intro-overlay" aria-hidden="true">
          <div className="intro-inner">
            {s.logo.src && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={s.logo.src} alt="" width={120} height={120} />
            )}
            <span>{s.tagline}</span>
          </div>
        </div>
      )}
      <Effects cursorGlow={t.cursorGlow} scrollProgress={t.scrollProgress} />
      {s.announcement.show && s.announcement.text && (
        <div className="announcement">
          <div className="wrap">
            {s.announcement.link ? (
              <SmartLink href={s.announcement.link}>
                {s.announcement.text} <Icon name="arrow" size={15} />
              </SmartLink>
            ) : (
              <span>{s.announcement.text}</span>
            )}
          </div>
        </div>
      )}
      <Header
        shortName={s.shortName}
        logo={s.logo}
        nav={s.nav}
        cta={s.navCta}
        socials={s.socials}
        allowToggle={t.allowToggle}
        kingschatLogo={s.links.kingschatLogo.src}
      />
      <main id="main" data-transitions={t.pageTransitions ? 'on' : 'off'}>
        {children}
      </main>
      <Footer content={content} />
      <LiveAttend consentText={s.members.consentText} />
      <TourHost />
      </MemberProvider>
    </>
  );
}

function Footer({ content }: { content: SiteContent }) {
  const s = content.settings;
  const c = s.contact;
  const gatherings = sortByWeek(content.gatherings.filter((g) => !g.hidden));
  const wa = whatsappLink(c.whatsapp, c.whatsappMessage);
  const socials = s.socials.filter((x) => x.url);
  const links = [...s.nav.filter((l) => l.label && l.href), ...(s.navCta.label && s.navCta.href ? [s.navCta] : [])];
  return (
    <footer className="site-footer">
      <div className="wrap footer-grid">
        <div className="footer-brand">
          {s.logo.src && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={s.logo.src} alt={s.logo.alt} width={64} height={64} className="footer-crest" />
          )}
          <p className="footer-name">{s.siteName}</p>
          {s.footer.note && <p className="muted">{s.footer.note}</p>}
          {socials.length > 0 && (
            <div className="footer-socials">
              {socials.map((x) => (
                <a key={x.id} href={x.url} target="_blank" rel="noopener noreferrer" className="icon-btn" aria-label={x.label || x.platform}>
                  <SocialMark platform={x.platform} size={19} kingschatLogo={s.links.kingschatLogo.src} />
                </a>
              ))}
            </div>
          )}
        </div>
        {gatherings.length > 0 && (
          <div>
            <h2 className="footer-h">Every week</h2>
            <ul className="footer-list">
              {gatherings.map((g) => (
                <li key={g.id}>
                  <span>{g.name}</span>
                  <span className="muted">
                    {DAYS_SHORT[g.day]} {shortTime(g.time)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div>
          <h2 className="footer-h">Explore</h2>
          <ul className="footer-list">
            {links.map((l) =>
              isNewHereLink(l.href) ? (
                <NewOnly key={l.href + l.label}>
                  <li>
                    <SmartLink href={l.href}>{l.label}</SmartLink>
                  </li>
                </NewOnly>
              ) : (
                <li key={l.href + l.label}>
                  <SmartLink href={l.href}>{l.label}</SmartLink>
                </li>
              ),
            )}
            <li>
              <SmartLink href="/account">My account</SmartLink>
            </li>
            <li>
              <SmartLink href="/attend">Record attendance</SmartLink>
            </li>
            <li>
              <SmartLink href="/privacy">Privacy policy</SmartLink>
            </li>
          </ul>
        </div>
        <div>
          <h2 className="footer-h">Say hi</h2>
          <ul className="footer-list">
            {wa && (
              <li>
                <a href={wa} target="_blank" rel="noopener noreferrer">
                  WhatsApp us
                </a>
              </li>
            )}
            {c.email && (
              <li>
                <a href={`mailto:${c.email}`}>{c.email}</a>
              </li>
            )}
            {c.phone && (
              <li>
                <a href={`tel:${c.phone.replace(/\s/g, '')}`}>{c.phone}</a>
              </li>
            )}
            {c.address && <li className="muted">{c.address}</li>}
          </ul>
        </div>
      </div>
      {s.tagline && (
        <div className="footer-big" aria-hidden="true">
          <div className="marquee-track">
            <span>{s.tagline} ✦ </span>
            <span>{s.tagline} ✦ </span>
          </div>
        </div>
      )}
      <div className="wrap footer-bottom">
        <p>
          © {new Date().getFullYear()} {s.footer.copyright}
        </p>
        <p className="muted">
          {[s.footer.affiliation, s.zone].filter(Boolean).join(' · ')}
        </p>
        <div className="footer-logos">
          {s.showUniversityLogo && s.universityLogo.src && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={s.universityLogo.src} alt={s.universityLogo.alt} height={40} className="logo-ufh" />
          )}
          {s.globalChurchMark.src && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={s.globalChurchMark.src} alt={s.globalChurchMark.alt} height={40} className="logo-blw" />
          )}
        </div>
      </div>
    </footer>
  );
}
