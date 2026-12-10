'use client';

// "pinned": the section sticks while the photos slide sideways as you scroll down.
// Falls back to a swipeable row on small screens and for people who prefer less motion.

import { useEffect, useRef, useState } from 'react';
import type { GalleryBlock } from '@/lib/types';
import { cx } from '@/lib/util';
import { Img } from './ui';
import { MutedVideo } from './ExtrasClient';

type Item = GalleryBlock['images'][number];

function Card({ item, i }: { item: Item; i: number }) {
  return (
    <figure className="gal-card" style={{ ['--d' as string]: `${(i % 4) * 70}ms` }}>
      {item.video ? <MutedVideo src={item.video} poster={item.src} title={item.alt || item.caption} /> : <Img img={{ src: item.src, alt: item.alt }} />}
      {item.caption && <figcaption>{item.caption}</figcaption>}
    </figure>
  );
}

export function Gallery({ layout, images }: { layout: GalleryBlock['layout']; images: Item[] }) {
  const outer = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [pinned, setPinned] = useState(false);

  useEffect(() => {
    if (layout !== 'pinned') return;
    const mq = window.matchMedia('(min-width: 900px) and (prefers-reduced-motion: no-preference)');
    const update = () => setPinned(mq.matches && images.length > 2);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [layout, images.length]);

  useEffect(() => {
    if (!pinned) return;
    const el = outer.current;
    const tr = track.current;
    if (!el || !tr) return;
    let raf = 0;
    const size = () => {
      const distance = Math.max(0, tr.scrollWidth - window.innerWidth + 96);
      el.style.height = `${window.innerHeight + distance}px`;
      el.dataset.distance = String(distance);
      tick();
    };
    const tick = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const distance = Number(el.dataset.distance || 0);
        const top = el.getBoundingClientRect().top;
        const p = Math.min(1, Math.max(0, -top / Math.max(1, distance)));
        tr.style.transform = `translate3d(${-p * distance}px,0,0)`;
      });
    };
    size();
    window.addEventListener('scroll', tick, { passive: true });
    window.addEventListener('resize', size);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', tick);
      window.removeEventListener('resize', size);
      el.style.height = '';
      tr.style.transform = '';
    };
  }, [pinned]);

  if (!images.length) return null;

  if (layout === 'grid') {
    return (
      <div className="wrap">
        <div className="gal-grid">
          {images.map((item, i) => (
            <div key={item.id} data-reveal="">
              <Card item={item} i={i} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div ref={outer} className={cx('gal-outer', pinned && 'is-pinned')}>
      <div className="gal-sticky">
        <div ref={track} className="gal-track" tabIndex={pinned ? undefined : 0} aria-label="Photo gallery">
          {images.map((item, i) => (
            <Card key={item.id} item={item} i={i} />
          ))}
        </div>
      </div>
    </div>
  );
}
