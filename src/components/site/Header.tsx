'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { ImageRef, Link as LinkT, Social } from '@/lib/types';
import { cx, focusStyle, isExternal } from '@/lib/util';
import { Icon, SocialMark } from './icons';
import { useMember } from './Member';
import { isNewHereLink } from '@/lib/util';
import { signOutHere } from '@/lib/members';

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
  const { member, savePrefs } = useMember();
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
    if (member) void savePrefs({ theme: next });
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
  kingschatLogo,
}: {
  shortName: string;
  logo: ImageRef;
  nav: LinkT[];
  cta: LinkT;
  socials: Social[];
  allowToggle: boolean;
  kingschatLogo?: string;
}) {
  const { ready, enabled, userId, member, returning } = useMember();
  const accountLabel = !userId ? 'Sign in' : member?.first_name ? member.first_name : 'My account';
  const raw = usePathname() || '/';
  const pathname = raw.replace(/^\/preview(?=\/|$)/, '') || '/';
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const [menuTop, setMenuTop] = useState<number | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setOpen(false);
    setAcctOpen(false);
  }, [raw]);

  const [acctOpen, setAcctOpen] = useState(false);
  const acctRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!acctOpen) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !acctRef.current?.contains(e.target as Node)) setAcctOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [acctOpen]);

  useEffect(() => {
    document.documentElement.classList.toggle('menu-open', open);
    if (!open) return;
    // The panel starts right under the header, wherever the header is (an announcement bar can push it down).
    setMenuTop(Math.max(0, headerRef.current?.getBoundingClientRect().bottom ?? 0));
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const isActive = (href: string) => !isExternal(href) && href !== '/' && (pathname === href || pathname.startsWith(`${href}/`));
  // "I'm new here" is for first-time visitors only.
  const links = nav.filter((l) => l.label && l.href && !(returning && isNewHereLink(l.href)));
  const showCta = !!(cta?.label && cta?.href) && !(returning && isNewHereLink(cta.href));

  return (
    <>
    <header ref={headerRef} className={cx('site-header', scrolled && 'is-scrolled', open && 'is-open')}>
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
          {enabled && !userId && (
            <Link
              href="/account"
              className={cx('icon-btn account-btn', !ready && 'is-loading', pathname === '/account' && 'is-active')}
              aria-label="Sign in or create an account"
              title="Sign in"
              data-tour="account"
            >
              <Icon name="user" size={19} />
              <span className="account-label">{accountLabel}</span>
            </Link>
          )}
          {enabled && userId && (
            <div className="account-menu-wrap" ref={acctRef}>
              <button
                type="button"
                className={cx('icon-btn account-btn', pathname === '/account' && 'is-active')}
                aria-haspopup="menu"
                aria-expanded={acctOpen}
                onClick={() => setAcctOpen((o) => !o)}
                title="My account"
                data-tour="account"
              >
                {member?.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={member.photo} alt="" width={26} height={26} className="account-avatar" style={focusStyle(member.photo)} />
                ) : (
                  <Icon name="user" size={19} />
                )}
                <span className="account-label">{accountLabel}</span>
              </button>
              {acctOpen && (
                <div className="account-menu" role="menu">
                  <Link href="/account" role="menuitem" onClick={() => setAcctOpen(false)}>
                    <Icon name="user" size={16} /> My account
                  </Link>
                  <Link href="/account?tab=dept" role="menuitem" onClick={() => setAcctOpen(false)}>
                    <Icon name="users" size={16} /> My department
                  </Link>
                  <button type="button" role="menuitem" onClick={() => void signOutHere()}>
                    <Icon name="logout" size={16} /> Sign out
                  </button>
                </div>
              )}
            </div>
          )}
          {showCta && (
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
    </header>

    {/* Outside the header: the header's blur would otherwise trap this fixed panel inside its own box. */}
    <div
      id="mobile-menu"
      className="mobile-menu"
      hidden={!open}
      style={menuTop !== null ? { top: menuTop } : undefined}
      role="dialog"
      aria-modal="true"
      aria-label="Menu"
    >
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
        {enabled && (
          <NavLink href="/account" className="btn btn-ghost mobile-cta" onClick={() => setOpen(false)}>
            <Icon name="user" size={18} />
            <span>{userId ? 'My account' : 'Sign in / create account'}</span>
          </NavLink>
        )}
        {enabled && userId && (
          <button type="button" className="btn btn-text mobile-cta" onClick={() => void signOutHere()}>
            <Icon name="logout" size={18} />
            <span>Sign out</span>
          </button>
        )}
        {showCta && (
          <NavLink href={cta.href} className="btn btn-gold mobile-cta" onClick={() => setOpen(false)}>
            {cta.label}
          </NavLink>
        )}
        <div className="mobile-socials">
          {socials
            .filter((s) => s.url)
            .map((s) => (
              <a key={s.id} href={s.url} target="_blank" rel="noopener noreferrer" className="icon-btn" aria-label={s.label || s.platform}>
                <SocialMark platform={s.platform} size={20} kingschatLogo={kingschatLogo} />
              </a>
            ))}
        </div>
    </div>
    </>
  );
}
