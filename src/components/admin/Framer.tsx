'use client';

// Frame a photo: drag it to choose what shows, zoom in, and preview it in the shapes the site uses
// (circle for people, cards, wide banners, tall hero). The framing is saved with the photo's address.

import { useEffect, useRef, useState, type PointerEvent as RPE } from 'react';
import { createPortal } from 'react-dom';
import { cx, focusStyle, plainSrc, readFocus, withFocus, type Focus } from '@/lib/util';

export type Shape = 'circle' | 'square' | 'card' | 'wide' | 'tall';

const SHAPES: { id: Shape; label: string; ratio: number }[] = [
  { id: 'circle', label: 'Circle', ratio: 1 },
  { id: 'square', label: 'Square', ratio: 1 },
  { id: 'card', label: 'Card 4:3', ratio: 4 / 3 },
  { id: 'wide', label: 'Wide 16:9', ratio: 16 / 9 },
  { id: 'tall', label: 'Tall 4:5', ratio: 4 / 5 },
];

export function Framer({ src, shape = 'card', onSave, onClose }: { src: string; shape?: Shape; onSave: (src: string) => void; onClose: () => void }) {
  const [f, setF] = useState<Focus>(() => readFocus(src) || { x: 50, y: 50, zoom: 1 });
  const [view, setView] = useState<Shape>(shape);
  const drag = useRef<{ x: number; y: number; fx: number; fy: number; w: number; h: number } | null>(null);
  const base = plainSrc(src);
  const preview = withFocus(base, f) || base;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const down = (e: RPE<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, fx: f.x, fy: f.y, w: r.width, h: r.height };
  };
  const move = (e: RPE<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    // Dragging the photo right shows more of its left side, so the focus point moves the other way.
    const k = 100 / Math.max(1, f.zoom);
    const x = Math.min(100, Math.max(0, d.fx - ((e.clientX - d.x) / d.w) * k));
    const y = Math.min(100, Math.max(0, d.fy - ((e.clientY - d.y) / d.h) * k));
    setF((cur) => ({ ...cur, x, y }));
  };
  const up = () => (drag.current = null);

  const ratio = SHAPES.find((s) => s.id === view)?.ratio ?? 1;

  return createPortal(
    <div className="a-modal-back" role="dialog" aria-modal="true" aria-label="Frame this photo" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="a-modal a-modal-wide a-framer">
        <div className="a-modal-head">
          <h2 className="a-h2">Frame this photo</h2>
          <button type="button" className="a-icon" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <p className="a-muted">Drag the photo to choose what shows, and use the slider to zoom in. The same framing is used everywhere this photo appears.</p>
        <div className="a-framer-shapes" role="tablist" aria-label="Preview shape">
          {SHAPES.map((s) => (
            <button key={s.id} type="button" className={cx('a-chip', view === s.id && 'is-on')} onClick={() => setView(s.id)}>
              {s.label}
            </button>
          ))}
        </div>
        <div className="a-framer-stage">
          <div
            className={cx('a-framer-frame', view === 'circle' && 'is-circle')}
            style={{ aspectRatio: String(ratio) }}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={base} alt="" draggable={false} style={focusStyle(preview) || { objectFit: 'cover' }} />
            <span className="a-framer-grid" aria-hidden="true" />
          </div>
          <div className="a-framer-minis" aria-hidden="true">
            {SHAPES.filter((s) => s.id !== 'square').map((s) => (
              <span key={s.id} className={cx('a-framer-mini', s.id === 'circle' && 'is-circle')} style={{ aspectRatio: String(s.ratio) }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={base} alt="" style={focusStyle(preview) || { objectFit: 'cover' }} />
              </span>
            ))}
          </div>
        </div>
        <label className="a-framer-zoom">
          <span>Zoom</span>
          <input type="range" min={1} max={4} step={0.01} value={f.zoom} onChange={(e) => setF({ ...f, zoom: Number(e.target.value) })} />
          <b>{Math.round(f.zoom * 100)}%</b>
        </label>
        <div className="a-row a-row-end">
          <button type="button" className="a-btn a-btn-ghost a-btn-sm" onClick={() => setF({ x: 50, y: 50, zoom: 1 })}>
            Reset
          </button>
          <button type="button" className="a-btn a-btn-default a-btn-sm" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="a-btn a-btn-primary a-btn-sm"
            onClick={() => {
              onSave(withFocus(base, f));
              onClose();
            }}
          >
            Use this framing
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
