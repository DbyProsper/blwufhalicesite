'use client';

import { useMemo, useState } from 'react';
import type { Cell } from '@/lib/types';
import { focusStyle, whatsappLink } from '@/lib/util';
import { Icon } from './icons';

export function CellFinder({
  cells,
  placeholder,
  whatsapp,
  whatsappMessage,
}: {
  cells: Cell[];
  placeholder: string;
  whatsapp: string;
  whatsappMessage: string;
}) {
  const [q, setQ] = useState('');
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return cells;
    return cells.filter((c) => [c.name, c.area, c.meets, c.leader].join(' ').toLowerCase().includes(s));
  }, [q, cells]);
  const ask = whatsappLink(whatsapp, 'Hi! Please connect me to a cell near my residence.');

  if (!cells.length) {
    return (
      <div className="empty" data-reveal="">
        <p>Cells are being set up for this semester.</p>
        {ask ? (
          <a className="btn btn-soft" href={ask} target="_blank" rel="noopener noreferrer">
            <Icon name="whatsapp" size={18} /> Ask to join a cell
          </a>
        ) : null}
      </div>
    );
  }

  return (
    <div className="cells">
      <label className="search" data-reveal="">
        <Icon name="search" size={18} />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={placeholder || 'Search by residence or area…'}
          aria-label="Search cells"
        />
      </label>
      <div className="cell-grid">
        {shown.map((c) => {
          const link = /^https?:/.test(c.contact) ? c.contact : whatsappLink(c.contact, whatsappMessage);
          return (
            <article className="cell-card" key={c.id}>
              <h3>{c.name}</h3>
              {c.area && (
                <p className="meta">
                  <Icon name="pin" size={16} /> {c.area}
                </p>
              )}
              {c.meets && (
                <p className="meta">
                  <Icon name="clock" size={16} /> {c.meets}
                </p>
              )}
              {c.leader && (
                <p className="cell-leader">
                  {c.leaderPhoto?.src ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.leaderPhoto.src} alt={c.leaderPhoto.alt || c.leader} width={40} height={40} loading="lazy" style={focusStyle(c.leaderPhoto.src)} />
                  ) : (
                    <span className="cell-leader-initial" aria-hidden="true">{c.leader.slice(0, 1)}</span>
                  )}
                  <span>
                    <small>Cell leader</small>
                    {c.leader}
                  </span>
                </p>
              )}
              {link && (
                <a className="chip-link" href={link} target="_blank" rel="noopener noreferrer">
                  <Icon name="whatsapp" size={16} /> Message the leader
                </a>
              )}
            </article>
          );
        })}
        {!shown.length && (
          <p className="muted">
            No cell matches “{q}”.{' '}
            {ask && (
              <a href={ask} target="_blank" rel="noopener noreferrer">
                Ask us on WhatsApp
              </a>
            )}
          </p>
        )}
      </div>
    </div>
  );
}
