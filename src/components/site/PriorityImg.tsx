'use client';

// The large photo at the top of a page loads first. It is rendered from a client component so that
// prefetching that page from somewhere else doesn't also queue its photo on the page you're on
// (which the browser reports as "preloaded but not used").

import type { CSSProperties } from 'react';

export function PriorityImg({ src, alt, style }: { src: string; alt: string; style?: CSSProperties }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} style={style} loading="eager" decoding="async" fetchPriority="high" />;
}
