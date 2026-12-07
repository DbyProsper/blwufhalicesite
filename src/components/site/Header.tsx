'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { ImageRef, Link as LinkT, Social } from '@/lib/types';
import { cx, isExternal } from '@/lib/util';
import { Icon, socialIcon } from './icons';

function NavLink({ href, className, children, onClick }: { href: string; className?: string; children: React.ReactNode; onClick?: () => void }) {
  if (isExternal(href)) {
    return (
      <a href={href} className={className} target="_blank" rel="noopener noreferrer" onClick={onClick}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className} onClick={onClick}>
      {children}
    </Link>
  );
}

export function ThemeToggle({ className }: { className?: string }) {
  const [mode, setMode] = useState<'dark' | 'light' | null>(null);
  useEffect(() => {
    setMode(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
  }, []);
  const toggle = () => {
    const next = mode === 'light' ? 'dark' : 'light';
    const root = document.documentElement;
    root.classList.add('theme-swap');
    root.dataset.theme = next;
    try {
      localStorage.setItem('blw-theme', next);
    } catch {}
    setMode(next);
    window.setTimeout(() => root.classList.remove('theme-swap'), 450);
  };
  return (
    <button
      type="button"
      className={cx('icon-btn', className)}
      onClick={toggle}
      aria-label={mode === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
      title={mode === 'light' ? 'Dark mode' : 'Light mode'}
    >
      <Icon name={mode === 'light' ? 'moon' : 'sun'} size={19} />
    </button>
  );
}

export function Header({
  shortName,
  logo,
  nav,
  cta,
  socials,
  allowToggle,
}: {
  shortName: string;
  logo: ImageRef;
  nav: LinkT[];
  cta: LinkT;
  socials: Social[];
  allowToggle: boolean;
}) {
  const raw = usePathname() || '/';
  const pathname = raw.replace(/^\/preview(?=\/|$)/, '') || '/';
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => setOpen(false), [raw]);

  useEffect(() => {
    document.documentElement.classList.toggle('menu-open', open);
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const isActive = (href: string) => !isExternal(href) && href !== '/' && (pathname === href || pathname.startsWith(`${href}/`));
  const links = nav.filter((l) => l.label && l.href);

  return (
    <header className={cx('site-header', scrolled && 'is-scrolled', open && 'is-open')}>
      <div className="wrap header-row">
        <Link href="/" className="brand" aria-label={`${shortName} home`}>
          {logo?.src && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo.src} alt="" width={40} height={40} className="brand-mark" />
          )}
          <span className="brand-name">{shortName}</span>
        </Link>

        <nav className="nav" aria-label="Main">
          {links.map((l) => (
            <NavLink key={l.href + l.label} href={l.href} className={cx('nav-link', isActive(l.href) && 'is-active')}>
              {l.label}
            </NavLink>
          ))}
        </nav>

        <div className="header-actions">
          {allowToggle && <ThemeToggle />}
          {cta?.label && cta?.href && (
            <NavLink href={cta.href} className="btn btn-gold btn-sm header-cta">
              {cta.label}
            </NavLink>
          )}
          <button
            type="button"
            className="icon-btn menu-btn"
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen((o) => !o)}
          >
            <Icon name={open ? 'close' : 'menu'} size={22} />
          </button>
        </div>
      </div>

      <div id="mobile-menu" className="mobile-menu" hidden={!open}>
        <nav aria-label="Mobile">
          {links.map((l, i) => (
            <NavLink
              key={l.href + l.label}
              href={l.href}
              className={cx('mobile-link', isActive(l.href) && 'is-active')}
              onClick={() => setOpen(false)}
            >
              <span className="mobile-num">{String(i + 1).padStart(2, '0')}</span>
              {l.label}
            </NavLink>
          ))}
        </nav>
        {cta?.label && cta?.href && (
          <NavLink href={cta.href} className="btn btn-gold mobile-cta" onClick={() => setOpen(false)}>
            {cta.label}
          </NavLink>
        )}
        <div className="mobile-socials">
          {socials
            .filter((s) => s.url)
            .map((s) => (
              <a key={s.id} href={s.url} target="_blank" rel="noopener noreferrer" className="icon-btn" aria-label={s.label || s.platform}>
                <Icon name={socialIcon[s.platform] || 'globe'} size={20} />
              </a>
            ))}
        </div>
      </div>
    </header>
  );
}
