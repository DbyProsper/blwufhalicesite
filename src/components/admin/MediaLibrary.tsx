'use client';

// Photo library: upload (shrunk to WebP in the browser first), browse, pick, copy link, delete.

import { useCallback, useEffect, useRef, useState } from 'react';
import type { MediaItem } from '@/lib/types';
import { cx } from '@/lib/util';
import { Btn } from './fields';

export const STARTER_PHOTOS = [
  '/images/hall-prayer.webp',
  '/images/lecture-elijah.webp',
  '/images/lecture-romans.webp',
  '/images/lecture-newcreation.webp',
  '/images/blw-campus-crest.jpg',
  '/images/blw-global-church.png',
  '/images/ufh-logo.png',
];

const MAX_SIDE = 2000;

/** Big phone photos become ~300–600 KB WebP files before they leave the device. */
async function shrink(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 400_000) return file;
    const w = Math.round(bmp.width * scale);
    const h = Math.round(bmp.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d')?.drawImage(bmp, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/webp', 0.82));
    if (!blob || blob.type !== 'image/webp' || blob.size >= file.size) return file;
    return new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.webp`, { type: 'image/webp' });
  } catch {
    return file;
  }
}

const kb = (n: number) => (n > 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`);

export function MediaLibrary({
  onPick,
  usedIn,
}: {
  onPick?: (src: string) => void;
  usedIn?: (src: string) => string[];
}) {
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [busy, setBusy] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [over, setOver] = useState(false);
  const [copied, setCopied] = useState('');
  const input = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/media', { cache: 'no-store' });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error);
      setItems(out.media);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load photos.');
      setItems([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function upload(files: FileList | File[]) {
    setError('');
    const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (!list.length) {
      setError('Choose photos (JPG, PNG, WebP or GIF).');
      return;
    }
    for (const original of list) {
      setBusy((b) => [...b, original.name]);
      try {
        const file = await shrink(original);
        if (file.size > 4_400_000) throw new Error(`${original.name} is too big even after shrinking. Try a smaller photo.`);
        const fd = new FormData();
        fd.append('file', file);
        const res = await fetch('/api/admin/media', { method: 'POST', body: fd });
        const out = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(out.error || `Could not upload ${original.name}.`);
        setItems((cur) => [out.item, ...(cur || [])]);
        if (onPick && list.length === 1) onPick(out.item.url);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Upload failed.');
      } finally {
        setBusy((b) => b.filter((n) => n !== original.name));
      }
    }
  }

  async function remove(item: MediaItem) {
    const uses = usedIn?.(item.url) ?? [];
    const msg = uses.length
      ? `This photo is used in: ${uses.slice(0, 5).join(', ')}${uses.length > 5 ? '…' : ''}.\n\nDelete it anyway? Those places will show no photo.`
      : 'Delete this photo permanently? This cannot be undone.';
    if (!window.confirm(msg)) return;
    const res = await fetch(`/api/admin/media?path=${encodeURIComponent(item.path)}`, { method: 'DELETE' });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(out.error || 'Could not delete.');
      return;
    }
    setItems((cur) => (cur || []).filter((x) => x.path !== item.path));
  }

  const Tile = ({ src, meta, item }: { src: string; meta?: string; item?: MediaItem }) => (
    <figure className="a-media-tile">
      <button type="button" className="a-media-img" onClick={() => onPick?.(src)} disabled={!onPick} title={onPick ? 'Use this photo' : undefined}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" loading="lazy" />
      </button>
      <figcaption>
        {meta && <span className="a-muted">{meta}</span>}
        <span className="a-media-actions">
          {onPick ? (
            <Btn small kind="primary" onClick={() => onPick(src)}>
              Use
            </Btn>
          ) : (
            <Btn
              small
              kind="ghost"
              onClick={async () => {
                await navigator.clipboard?.writeText(src.startsWith('/') ? `${location.origin}${src}` : src);
                setCopied(src);
                window.setTimeout(() => setCopied(''), 1500);
              }}
            >
              {copied === src ? 'Copied' : 'Copy link'}
            </Btn>
          )}
          {item && !onPick && (
            <Btn small kind="danger" onClick={() => remove(item)}>
              Delete
            </Btn>
          )}
        </span>
      </figcaption>
    </figure>
  );

  return (
    <div className="a-media">
      <div
        className={cx('a-drop', over && 'is-over')}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (e.dataTransfer.files?.length) upload(e.dataTransfer.files);
        }}
      >
        <p>
          <strong>Drop photos here</strong> or
        </p>
        <Btn kind="primary" onClick={() => input.current?.click()}>
          Upload photos
        </Btn>
        <input
          ref={input}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) upload(e.target.files);
            e.target.value = '';
          }}
        />
        <p className="a-help">Photos are resized and compressed on your device before uploading, so phone photos are fine.</p>
        {busy.length > 0 && <p className="a-status-msg">Uploading {busy.join(', ')}…</p>}
        {error && <p className="a-error">{error}</p>}
      </div>

      <h3 className="a-h3">Uploaded</h3>
      {items === null ? (
        <p className="a-muted">Loading…</p>
      ) : items.length === 0 ? (
        <p className="a-empty">No uploads yet.</p>
      ) : (
        <div className="a-media-grid">
          {items.map((it) => (
            <Tile key={it.path} src={it.url} item={it} meta={kb(it.size)} />
          ))}
        </div>
      )}

      <h3 className="a-h3">Starter photos</h3>
      <div className="a-media-grid">
        {STARTER_PHOTOS.map((src) => (
          <Tile key={src} src={src} />
        ))}
      </div>
    </div>
  );
}
