'use client';

// Shown only on /preview pages: keeps clicks inside the preview, tells admins what's left to fill in,
// and takes orders from the admin screen around it (refresh after a save, open a page, show a section).

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

const SKIP = /^\/(preview|api|media|images|admin|_next)(\/|$)/;

type Order = { type: 'blw:refresh' } | { type: 'blw:navigate'; path: string } | { type: 'blw:scroll'; id: string };

export function PreviewBar({ placeholders, pageTitle }: { placeholders: number; pageTitle: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [framed, setFramed] = useState(false);

  useEffect(() => {
    setFramed(window.self !== window.top);
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement).closest('a');
      if (!a || a.target === '_blank') return;
      const href = a.getAttribute('href') || '';
      if (!href.startsWith('/') || href.startsWith('//') || SKIP.test(href)) return;
      e.preventDefault();
      router.push(`/preview${href === '/' ? '' : href}`);
    };
    const onMessage = (e: MessageEvent<Order>) => {
      if (e.origin !== window.location.origin || e.source !== window.parent || !e.data || typeof e.data !== 'object') return;
      const order = e.data;
      if (order.type === 'blw:refresh') router.refresh();
      if (order.type === 'blw:navigate' && typeof order.path === 'string' && order.path.startsWith('/') && !order.path.startsWith('//')) {
        router.push(`/preview${order.path === '/' ? '' : order.path}`);
      }
      if (order.type === 'blw:scroll' && typeof order.id === 'string') {
        const holder = document.querySelector(`[data-block-id="${CSS.escape(order.id)}"]`);
        const target = holder?.firstElementChild as HTMLElement | null;
        if (target) {
          target.querySelectorAll('[data-reveal]').forEach((el) => el.classList.add('in'));
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    };
    document.addEventListener('click', onClick, true);
    window.addEventListener('message', onMessage);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('message', onMessage);
    };
  }, [router]);

  // Let the admin screen know which page is showing.
  useEffect(() => {
    if (window.self !== window.top) {
      window.parent.postMessage({ type: 'blw:preview-path', path: pathname.replace(/^\/preview/, '') || '/' }, window.location.origin);
    }
  }, [pathname]);

  return (
    <div className="preview-bar" role="note">
      <span className="preview-dot" aria-hidden="true" />
      <span>
        <b>Preview</b> · {pageTitle} · not live yet
      </span>
      {placeholders > 0 && <span className="preview-ph">{placeholders} placeholder{placeholders === 1 ? '' : 's'} left</span>}
      {!framed && (
        <Link href="/admin" className="preview-back">
          Back to admin
        </Link>
      )}
    </div>
  );
}
