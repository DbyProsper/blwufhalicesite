import Link from 'next/link';
import { Fragment, type CSSProperties, type ReactNode } from 'react';
import type { ImageRef, Link as LinkT } from '@/lib/types';
import { cx, focusStyle, isExternal } from '@/lib/util';
import { Icon, type IconName } from './icons';
import { NewOnly } from './NewOnly';
import { PriorityImg } from './PriorityImg';
import { isNewHereLink } from '@/lib/util';

export const vars = (o: Record<string, string | number>) => o as CSSProperties;

/** Internal links use client navigation; external ones open in a new tab; files download. */
export function SmartLink({
  href,
  className,
  children,
  label,
}: {
  href: string;
  className?: string;
  children: ReactNode;
  label?: string;
}) {
  if (!href) return <span className={className}>{children}</span>;
  if (href.startsWith('/api/') || href.startsWith('/media/')) {
    return (
      <a href={href} className={className} aria-label={label}>
        {children}
      </a>
    );
  }
  if (isExternal(href)) {
    const web = /^(https?:)?\/\//.test(href);
    return (
      <a
        href={href}
        className={className}
        aria-label={label}
        target={web ? '_blank' : undefined}
        rel={web ? 'noopener noreferrer' : undefined}
      >
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className} aria-label={label}>
      {children}
    </Link>
  );
}

export function Btn({
  link,
  variant = 'gold',
  icon,
  className,
}: {
  link?: Partial<LinkT> | null;
  variant?: 'gold' | 'ghost' | 'soft' | 'text';
  icon?: IconName;
  className?: string;
}) {
  if (!link?.label || !link?.href) return null;
  const btn = (
    <SmartLink href={link.href} className={cx('btn', `btn-${variant}`, className)}>
      {icon && <Icon name={icon} size={18} />}
      <span>{link.label}</span>
    </SmartLink>
  );
  return isNewHereLink(link.href) ? <NewOnly>{btn}</NewOnly> : btn;
}

/** Two of the starter photos are phone screenshots; these crops hide the carousel arrows and badge. */
function cropFor(src: string) {
  if (/\/images\/lecture-/.test(src)) return 'crop-ig';
  if (/\/images\/hall-prayer/.test(src)) return 'crop-badge';
  return '';
}

export function Img({
  img,
  className,
  priority,
}: {
  img?: Partial<ImageRef> | null;
  className?: string;
  priority?: boolean;
}) {
  if (!img?.src) return null;
  return (
    <span className={cx('img', cropFor(img.src), className)}>
      {priority ? (
        <PriorityImg src={img.src} alt={img.alt || ''} style={focusStyle(img.src)} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={img.src} alt={img.alt || ''} style={focusStyle(img.src)} loading="lazy" decoding="async" />
      )}
    </span>
  );
}

/** A heading whose words rise into place one after another. "\n" makes a line break. */
export function Heading({
  as: Tag = 'h2',
  text,
  highlight,
  className,
}: {
  as?: 'h1' | 'h2' | 'h3';
  text: string;
  highlight?: string;
  className?: string;
}) {
  if (!text && !highlight) return null;
  let i = 0;
  const lines = (text || '').split('\n');
  const glue = highlight && /^[\p{L}\p{N}]/u.test(highlight) ? ' ' : '';
  return (
    <Tag className={cx('split', className)} data-reveal="">
      {lines.map((line, li) => {
        const words = line.split(/\s+/).filter(Boolean);
        return (
          <Fragment key={li}>
            {li > 0 && <br />}
            {words.map((w, wi) => (
              <Fragment key={wi}>
                <span className="w">
                  <span style={vars({ '--i': i++ })}>{w}</span>
                </span>
                {wi < words.length - 1 ? ' ' : ''}
              </Fragment>
            ))}
          </Fragment>
        );
      })}
      {highlight && (
        <>
          {glue}
          <span className="w">
            <span className="hl" style={vars({ '--i': i++ })}>
              {highlight}
            </span>
          </span>
        </>
      )}
    </Tag>
  );
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  if (!children) return null;
  return (
    <span className={cx('eyebrow', className)} data-reveal="">
      {children}
    </span>
  );
}

export function SectionHead({
  eyebrow,
  heading,
  highlight,
  intro,
  children,
  center,
}: {
  eyebrow?: string;
  heading?: string;
  highlight?: string;
  intro?: string;
  children?: ReactNode;
  center?: boolean;
}) {
  if (!eyebrow && !heading && !intro && !children) return null;
  return (
    <div className={cx('section-head', center && 'center')}>
      <div>
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        {heading && <Heading text={heading} highlight={highlight} className="h2" />}
        {intro && (
          <p className="intro" data-reveal="">
            {intro}
          </p>
        )}
      </div>
      {children && <div className="section-head-aside" data-reveal="">{children}</div>}
    </div>
  );
}
