'use client';

// Site-wide motion: reveal-on-scroll, parallax, scroll progress, the orb drift, the cursor glow
// and the one-time intro. Everything stands still for people who prefer reduced motion.

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

export function Effects({ cursorGlow, scrollProgress }: { cursorGlow: boolean; scrollProgress: boolean }) {
  const pathname = usePathname();
  const glow = useRef<HTMLDivElement>(null);

  // Reveal elements as they scroll into view (re-scans after every navigation and DOM change).
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add('in');
            io.unobserve(e.target);
          }
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -6% 0px' },
    );
    let queued = 0;
    const scan = () => {
      queued = 0;
      document.querySelectorAll('[data-reveal]:not(.in)').forEach((el) => {
        if (reduce) el.classList.add('in');
        else io.observe(el);
      });
    };
    scan();
    const mo = new MutationObserver(() => {
      if (!queued) queued = requestAnimationFrame(scan);
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
      cancelAnimationFrame(queued);
    };
  }, [pathname]);

  // Scroll-linked values: progress bar, orb drift, parallax.
  useEffect(() => {
    const root = document.documentElement;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Write transforms straight onto the few moving elements. Changing a custom property on <html> every
    // frame made the browser restyle the whole page on each scroll step, which is what made phones slow.
    const bar = document.querySelector<HTMLElement>('.scroll-progress');
    const orbs = document.querySelector<HTMLElement>('.orb-field');
    const parallax = Array.from(document.querySelectorAll<HTMLElement>('[data-parallax]'));
    let raf = 0;
    const frame = () => {
      raf = 0;
      const y = window.scrollY;
      if (bar) {
        const max = root.scrollHeight - window.innerHeight;
        bar.style.transform = `scaleX(${max > 0 ? Math.min(1, y / max) : 0})`;
      }
      if (reduce) return;
      if (orbs) orbs.style.transform = `translate3d(0, ${(-y * 0.06).toFixed(1)}px, 0)`;
      parallax.forEach((el) => {
        const f = parseFloat(el.dataset.parallax || '0');
        const box = (el.parentElement || el).getBoundingClientRect();
        if (box.bottom < -200 || box.top > window.innerHeight + 200) return;
        const off = (box.top + box.height / 2 - window.innerHeight / 2) * f;
        el.style.transform = `translate3d(0, ${off.toFixed(1)}px, 0)`;
      });
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
    frame();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [pathname]);

  // Soft light that follows the mouse (desktop only).
  useEffect(() => {
    const el = glow.current;
    if (!cursorGlow || !el) return;
    if (!window.matchMedia('(pointer: fine) and (prefers-reduced-motion: no-preference)').matches) return;
    let raf = 0;
    let x = 0;
    let y = 0;
    const move = (e: PointerEvent) => {
      x = e.clientX;
      y = e.clientY;
      if (!raf)
        raf = requestAnimationFrame(() => {
          raf = 0;
          el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
          el.style.opacity = '1';
        });
    };
    const leave = () => (el.style.opacity = '0');
    window.addEventListener('pointermove', move, { passive: true });
    document.documentElement.addEventListener('pointerleave', leave);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', leave);
    };
  }, [cursorGlow]);

  // The crest intro plays once per visit; the theme script decides whether it shows at all.
  useEffect(() => {
    const root = document.documentElement;
    if (!root.classList.contains('intro')) return;
    const t = window.setTimeout(() => {
      root.classList.remove('intro');
      try {
        sessionStorage.setItem('blw-intro', '1');
      } catch {}
    }, 2300);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <>
      {scrollProgress && <div className="scroll-progress" aria-hidden="true" />}
      {cursorGlow && <div ref={glow} className="cursor-glow" aria-hidden="true" />}
    </>
  );
}
