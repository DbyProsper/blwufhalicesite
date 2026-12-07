import type { Metadata } from 'next';
import type { Page, SiteContent } from './types';
import { SITE_URL } from './env';
import { stripPlaceholders } from './util';

/** The content visitors see: no [PLACEHOLDERS], no hidden pages in navigation. */
export function publicView(content: SiteContent): SiteContent {
  return stripPlaceholders(content);
}

export function findPage(content: SiteContent, slug: string[] | undefined): Page | undefined {
  const path = (slug ?? []).map((s) => decodeURIComponent(s)).join('/').toLowerCase();
  return content.pages.find((p) => p.slug.toLowerCase() === path);
}

const abs = (src: string) => (!src ? '' : /^https?:/.test(src) ? src : `${SITE_URL}${src.startsWith('/') ? '' : '/'}${src}`);

export function siteMetadata(content: SiteContent): Metadata {
  const s = content.settings;
  const title = s.seo.title || s.siteName;
  const description = s.seo.description || s.description;
  const icon = s.logo.src || '/images/blw-campus-crest.jpg';
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: title, template: `%s · ${s.shortName}` },
    description,
    applicationName: s.shortName,
    icons: { icon, apple: icon },
    openGraph: {
      type: 'website',
      locale: 'en_ZA',
      siteName: s.siteName,
      title,
      description,
      images: s.seo.image.src ? [{ url: s.seo.image.src, alt: s.seo.image.alt }] : undefined,
    },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export function pageMetadata(content: SiteContent, page: Page): Metadata {
  const s = content.settings;
  const description = page.seoDescription || s.seo.description || s.description;
  const path = page.slug ? `/${page.slug}` : '/';
  const title = page.slug ? page.seoTitle || page.title : s.seo.title || s.siteName;
  // A page's openGraph/twitter replace the site-wide ones rather than merging, so repeat the shared parts here.
  const images = s.seo.image.src ? [{ url: s.seo.image.src, alt: s.seo.image.alt }] : undefined;
  return {
    title: page.slug ? title : { absolute: title },
    description,
    alternates: { canonical: path },
    openGraph: { type: 'website', locale: 'en_ZA', siteName: s.siteName, title, description, url: path, images },
    twitter: { card: 'summary_large_image', title, description, images },
  };
}

export function themeScript(defaultMode: string, allowToggle: boolean, intro: boolean) {
  const def = JSON.stringify(['dark', 'light', 'system'].includes(defaultMode) ? defaultMode : 'dark');
  return `(function(){try{var d=document.documentElement,m=${allowToggle ? "localStorage.getItem('blw-theme')" : 'null'}||${def};if(m==='system'){m=matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'}d.dataset.theme=m;d.classList.add('js');${
    intro
      ? "if(!sessionStorage.getItem('blw-intro')&&!matchMedia('(prefers-reduced-motion: reduce)').matches){d.classList.add('intro')}"
      : ''
  }}catch(e){document.documentElement.dataset.theme='dark'}})();`;
}

export function jsonLd(content: SiteContent) {
  const s = content.settings;
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Church',
    name: s.siteName,
    alternateName: s.shortName,
    description: s.description,
    url: SITE_URL,
    logo: abs(s.logo.src),
    image: abs(s.seo.image.src),
    email: s.contact.email || undefined,
    telephone: s.contact.phone || undefined,
    address: {
      '@type': 'PostalAddress',
      streetAddress: s.contact.address || undefined,
      addressLocality: 'Alice',
      addressRegion: 'Eastern Cape',
      addressCountry: 'ZA',
    },
    sameAs: s.socials.map((x) => x.url).filter((u) => /^https?:/.test(u)),
  };
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
