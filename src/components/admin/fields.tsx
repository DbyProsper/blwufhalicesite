'use client';

// Form controls generated from the field lists in lib/schemas.ts.

import { createContext, useContext, useId, useState, type ReactNode } from 'react';
import type { Field } from '@/lib/schemas';
import { cx, focusStyle, isPlaceholder, plainSrc, readFocus, slugify, youtubeEmbed } from '@/lib/util';
import { Framer, type Shape } from './Framer';
import { sb } from '@/lib/members';

type Obj = Record<string, unknown>;

/** Opens the photo library and resolves with the chosen photo's address (or null). */
export const MediaCtx = createContext<{ pick: () => Promise<string | null> }>({ pick: async () => null });

export function Btn({
  children,
  onClick,
  kind = 'default',
  small,
  disabled,
  title,
  type = 'button',
}: {
  children: ReactNode;
  onClick?: () => void;
  kind?: 'default' | 'primary' | 'danger' | 'ghost';
  small?: boolean;
  disabled?: boolean;
  title?: string;
  type?: 'button' | 'submit';
}) {
  return (
    <button type={type} className={cx('a-btn', `a-btn-${kind}`, small && 'a-btn-sm')} onClick={onClick} disabled={disabled} title={title}>
      {children}
    </button>
  );
}

function PhHint({ value }: { value: unknown }) {
  if (typeof value !== 'string' || !isPlaceholder(value)) return null;
  return <span className="a-ph-hint">Fill this in — text in [brackets] is hidden on the live site.</span>;
}

function Label({ field, htmlFor }: { field: Field; htmlFor?: string }) {
  if (!field.label) return null;
  return (
    <label className="a-label" htmlFor={htmlFor}>
      {field.label}
    </label>
  );
}

function ImagePreview({ src }: { src: string }) {
  if (!src) return <div className="a-thumb a-thumb-empty">No photo</div>;
  // eslint-disable-next-line @next/next/no-img-element
  return (
    <span className="a-thumb-frame">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="a-thumb" src={src} alt="" style={focusStyle(src)} />
    </span>
  );
}

export function ImageControl({ src, onChange, shape }: { src: string; onChange: (src: string) => void; shape?: Shape }) {
  const media = useContext(MediaCtx);
  const [framing, setFraming] = useState(false);
  const framed = !!readFocus(src);
  return (
    <div className="a-image">
      <ImagePreview src={src} />
      <div className="a-image-actions">
        <Btn
          small
          onClick={async () => {
            const picked = await media.pick();
            if (picked) onChange(picked);
          }}
        >
          {src ? 'Change photo' : 'Choose photo'}
        </Btn>
        {src && (
          <Btn small onClick={() => setFraming(true)} title="Move and zoom the photo inside its frame">
            {framed ? 'Adjust framing' : 'Crop & zoom'}
          </Btn>
        )}
        {framed && (
          <Btn small kind="ghost" onClick={() => onChange(plainSrc(src))}>
            Reset framing
          </Btn>
        )}
        {src && (
          <Btn small kind="ghost" onClick={() => onChange('')}>
            Remove
          </Btn>
        )}
      </div>
      {framing && <Framer src={src} shape={shape} onSave={onChange} onClose={() => setFraming(false)} />}
    </div>
  );
}

function Toggle({ checked, onChange, label, help }: { checked: boolean; onChange: (v: boolean) => void; label: string; help?: string }) {
  return (
    <label className="a-toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="a-switch" aria-hidden="true" />
      <span>
        <span className="a-toggle-label">{label}</span>
        {help && <span className="a-help">{help}</span>}
      </span>
    </label>
  );
}

function StringsControl({ value, onChange, id }: { value: string[]; onChange: (v: string[]) => void; id: string }) {
  const [text, setText] = useState(value.join('\n'));
  const parsed = text.split('\n').map((s) => s.trim()).filter(Boolean).join('\n');
  // Undo/redo or a restore changed the words from outside: show those instead.
  if (parsed !== value.join('\n')) setText(value.join('\n'));
  return (
    <textarea
      id={id}
      className="a-input"
      rows={Math.min(8, Math.max(3, value.length + 1))}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        onChange(e.target.value.split('\n').map((s) => s.trim()).filter(Boolean));
      }}
    />
  );
}

const VIDEO_MAX_MB = 50;

/** Upload a video (or any file) straight to Supabase Storage from the browser, or paste a YouTube/file link. */
function VideoControl({ src, onChange }: { src: string; onChange: (src: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const yt = youtubeEmbed(src);

  async function upload(file: File) {
    setError('');
    const c = sb();
    if (!c) return setError('Uploading needs the Supabase database. Paste a link instead.');
    if (file.size > VIDEO_MAX_MB * 1024 * 1024) {
      return setError(
        `That file is ${(file.size / 1048576).toFixed(0)} MB. The limit is ${VIDEO_MAX_MB} MB: trim or compress it, or upload it to YouTube and paste the link.`,
      );
    }
    setBusy(true);
    const ext = (file.name.split('.').pop() || 'mp4').toLowerCase();
    const base = slugify(file.name.replace(/\.[^.]+$/, '')).slice(0, 40) || 'video';
    const path = `videos/${Date.now()}-${base}.${ext}`;
    const { error: err } = await c.storage.from('media').upload(path, file, { contentType: file.type || undefined, upsert: false });
    setBusy(false);
    if (err) return setError(err.message);
    onChange(c.storage.from('media').getPublicUrl(path).data.publicUrl);
  }

  return (
    <div className="a-video">
      {src ? (
        <div className="a-video-preview">
          {yt ? (
            <iframe src={yt} title="Video preview" allowFullScreen />
          ) : (
            <video src={src} controls muted playsInline preload="metadata" />
          )}
        </div>
      ) : null}
      <div className="a-row">
        <label className={cx('a-btn a-btn-default a-btn-sm', busy && 'is-busy')}>
          {busy ? 'Uploading…' : src ? 'Replace with upload' : 'Upload a video'}
          <input
            type="file"
            accept="video/mp4,video/webm,video/quicktime,audio/mpeg,application/pdf"
            hidden
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void upload(f);
            }}
          />
        </label>
        {src && (
          <Btn small kind="ghost" onClick={() => onChange('')}>
            Remove
          </Btn>
        )}
      </div>
      <input className="a-input" placeholder="…or paste a YouTube or video link" value={src} onChange={(e) => onChange(e.target.value)} />
      <span className="a-help">MP4 works on every phone. Up to {VIDEO_MAX_MB} MB; longer videos are best on YouTube.</span>
      {error && <span className="a-error">{error}</span>}
    </div>
  );
}

export function FieldControl({ field, value, onChange }: { field: Field; value: unknown; onChange: (v: unknown) => void }) {
  const id = useId();
  const str = typeof value === 'string' ? value : value === undefined || value === null ? '' : String(value);
  const ph = typeof value === 'string' && isPlaceholder(value);

  switch (field.type) {
    case 'text':
    case 'url':
    case 'email':
    case 'tel':
    case 'date':
    case 'time':
      return (
        <div className="a-field">
          <Label field={field} htmlFor={id} />
          <input
            id={id}
            className={cx('a-input', ph && 'has-ph')}
            type={field.type}
            value={str}
            placeholder={field.placeholder}
            onChange={(e) => onChange(e.target.value)}
          />
          <PhHint value={value} />
          {field.help && <span className="a-help">{field.help}</span>}
        </div>
      );
    case 'textarea':
    case 'markdown':
      return (
        <div className="a-field">
          <Label field={field} htmlFor={id} />
          <textarea
            id={id}
            className={cx('a-input', ph && 'has-ph')}
            rows={field.rows ?? 3}
            value={str}
            placeholder={field.placeholder}
            onChange={(e) => onChange(e.target.value)}
          />
          <PhHint value={value} />
          {field.type === 'markdown' && (
            <span className="a-help">
              Leave an empty line between paragraphs. **bold**, *italic*, [link text](https://…), lines starting with “- ” become a list.
            </span>
          )}
          {field.help && <span className="a-help">{field.help}</span>}
        </div>
      );
    case 'number':
      return (
        <div className="a-field">
          <Label field={field} htmlFor={id} />
          <input
            id={id}
            className="a-input a-input-short"
            type="number"
            min={field.min}
            max={field.max}
            step={field.step ?? 1}
            value={Number.isFinite(value as number) ? (value as number) : ''}
            onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))}
          />
          {field.help && <span className="a-help">{field.help}</span>}
        </div>
      );
    case 'toggle':
      return (
        <div className="a-field">
          <Toggle checked={!!value} onChange={onChange} label={field.label} help={field.help} />
        </div>
      );
    case 'select': {
      const numeric = typeof field.options[0]?.value === 'number';
      return (
        <div className="a-field">
          <Label field={field} htmlFor={id} />
          <select
            id={id}
            className="a-input"
            value={str}
            onChange={(e) => onChange(numeric ? Number(e.target.value) : e.target.value)}
          >
            {field.options.map((o) => (
              <option key={String(o.value)} value={String(o.value)}>
                {o.label}
              </option>
            ))}
          </select>
          {field.help && <span className="a-help">{field.help}</span>}
        </div>
      );
    }
    case 'color':
      return (
        <div className="a-field">
          <Label field={field} htmlFor={id} />
          <div className="a-row">
            <input id={id} type="color" className="a-color" value={/^#[0-9a-f]{6}$/i.test(str) ? str : '#000000'} onChange={(e) => onChange(e.target.value)} />
            <input className="a-input a-input-short" value={str} onChange={(e) => onChange(e.target.value)} />
          </div>
        </div>
      );
    case 'image': {
      const img = (value as { src?: string; alt?: string }) || {};
      return (
        <div className="a-field">
          <Label field={field} />
          <ImageControl shape={field.shape} src={img.src || ''} onChange={(src) => onChange({ ...img, src, alt: src ? img.alt || '' : '' })} />
          {img.src && (
            <input
              className={cx('a-input', isPlaceholder(img.alt) && 'has-ph')}
              placeholder="Describe the photo (for screen readers and Google)"
              value={img.alt || ''}
              onChange={(e) => onChange({ ...img, alt: e.target.value })}
            />
          )}
          {field.help && <span className="a-help">{field.help}</span>}
        </div>
      );
    }
    case 'video':
      return (
        <div className="a-field">
          <Label field={field} />
          <VideoControl src={str} onChange={onChange} />
          {field.help && <span className="a-help">{field.help}</span>}
        </div>
      );
    case 'imageSrc':
      return (
        <div className="a-field">
          <Label field={field} />
          <ImageControl shape={field.shape} src={str} onChange={onChange} />
        </div>
      );
    case 'link': {
      const link = (value as { label?: string; href?: string }) || {};
      return (
        <div className="a-field">
          <Label field={field} />
          <div className="a-row a-row-wrap">
            <input
              className={cx('a-input', isPlaceholder(link.label) && 'has-ph')}
              placeholder="Button text"
              value={link.label || ''}
              onChange={(e) => onChange({ ...link, label: e.target.value })}
            />
            <input
              className="a-input"
              placeholder="/page or https://…"
              value={link.href || ''}
              onChange={(e) => onChange({ ...link, href: e.target.value })}
            />
          </div>
          <span className="a-help">{field.help || 'Leave the text empty to hide this button.'}</span>
        </div>
      );
    }
    case 'strings':
      return (
        <div className="a-field">
          <Label field={field} htmlFor={id} />
          <StringsControl id={id} value={Array.isArray(value) ? (value as string[]) : []} onChange={onChange} />
          {field.help && <span className="a-help">{field.help}</span>}
        </div>
      );
    case 'list':
      return (
        <div className="a-field">
          <Label field={field} />
          {field.help && <span className="a-help">{field.help}</span>}
          <ListControl
            items={Array.isArray(value) ? (value as Obj[]) : []}
            fields={field.item}
            itemLabel={field.itemLabel}
            titleKey={field.titleKey}
            make={field.make}
            onChange={onChange}
          />
        </div>
      );
    case 'group':
      return (
        <div className={cx('a-group', !field.label && 'a-group-plain')}>
          {field.label && <div className="a-group-title">{field.label}</div>}
          {field.help && <span className="a-help">{field.help}</span>}
          <FieldsEditor fields={field.fields} value={(value as Obj) || {}} onChange={onChange} />
        </div>
      );
  }
}

export function FieldsEditor({ fields, value, onChange }: { fields: Field[]; value: Obj; onChange: (v: Obj) => void }) {
  return (
    <div className="a-fields">
      {fields.map((f) => (
        <FieldControl key={f.k} field={f} value={value?.[f.k]} onChange={(v) => onChange({ ...value, [f.k]: v })} />
      ))}
    </div>
  );
}

export function move<T>(list: T[], from: number, to: number) {
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

function ListControl({
  items,
  fields,
  itemLabel,
  titleKey,
  make,
  onChange,
}: {
  items: Obj[];
  fields: Field[];
  itemLabel: string;
  titleKey?: string;
  make: () => Obj;
  onChange: (v: Obj[]) => void;
}) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="a-list">
      {items.map((item, i) => {
        const title = (titleKey && typeof item[titleKey] === 'string' && (item[titleKey] as string)) || `${itemLabel[0].toUpperCase()}${itemLabel.slice(1)} ${i + 1}`;
        const thumb = typeof item.src === 'string' ? item.src : '';
        const hasPh = JSON.stringify(item).match(/\[[^\]\n]+\](?!\()/);
        return (
          <div key={(item.id as string) || i} className={cx('a-list-item', open === i && 'is-open')}>
            <div className="a-list-head">
              <button type="button" className="a-list-title" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>
                {thumb && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={thumb} alt="" className="a-list-thumb" style={focusStyle(thumb)} />
                )}
                <span>{title}</span>
                {hasPh && <span className="a-pill a-pill-ph">to fill in</span>}
              </button>
              <div className="a-list-actions">
                <button type="button" className="a-icon" title="Move up" onClick={() => onChange(move(items, i, i - 1))} disabled={i === 0}>
                  ↑
                </button>
                <button type="button" className="a-icon" title="Move down" onClick={() => onChange(move(items, i, i + 1))} disabled={i === items.length - 1}>
                  ↓
                </button>
                <button
                  type="button"
                  className="a-icon a-icon-danger"
                  title={`Remove ${itemLabel}`}
                  onClick={() => {
                    if (window.confirm(`Remove this ${itemLabel}?`)) onChange(items.filter((_, j) => j !== i));
                  }}
                >
                  ✕
                </button>
              </div>
            </div>
            {open === i && (
              <div className="a-list-body">
                <FieldsEditor fields={fields} value={item} onChange={(v) => onChange(items.map((x, j) => (j === i ? v : x)))} />
              </div>
            )}
          </div>
        );
      })}
      <Btn
        small
        onClick={() => {
          onChange([...items, make()]);
          setOpen(items.length);
        }}
      >
        + Add {itemLabel}
      </Btn>
    </div>
  );
}

/** A list of records (gatherings, events…) shown as rows that open into an editor. */
export function CollectionEditor<T extends { id: string }>({
  items,
  onChange,
  fields,
  make,
  title,
  subtitle,
  badge,
  addLabel,
  empty,
  openId,
  setOpenId,
  addAtTop,
  noReorder,
}: {
  noReorder?: boolean;
  items: T[];
  onChange: (items: T[]) => void;
  fields: Field[];
  make: () => T;
  title: (item: T) => string;
  subtitle?: (item: T) => string;
  badge?: (item: T, index: number) => ReactNode;
  addLabel: string;
  empty: string;
  openId: string | null;
  setOpenId: (id: string | null) => void;
  addAtTop?: boolean;
}) {
  const add = () => {
    const item = make();
    onChange(addAtTop ? [item, ...items] : [...items, item]);
    setOpenId(item.id);
  };
  return (
    <div className="a-collection">
      <Btn kind="primary" onClick={add}>
        + {addLabel}
      </Btn>
      {!items.length && <p className="a-empty">{empty}</p>}
      {items.map((item, i) => {
        const open = openId === item.id;
        const hasPh = /\[[^\]\n]+\](?!\()/.test(JSON.stringify(item));
        return (
          <div key={item.id} className={cx('a-card', 'a-coll-item', open && 'is-open')}>
            <div className="a-coll-head">
              <button type="button" className="a-coll-title" onClick={() => setOpenId(open ? null : item.id)} aria-expanded={open}>
                <strong>{title(item) || 'Untitled'}</strong>
                {subtitle && <span className="a-muted">{subtitle(item)}</span>}
              </button>
              <div className="a-coll-badges">
                {hasPh && <span className="a-pill a-pill-ph">to fill in</span>}
                {badge?.(item, i)}
              </div>
              <div className="a-list-actions">
                {!noReorder && (
                  <>
                    <button type="button" className="a-icon" title="Move up" onClick={() => onChange(move(items, i, i - 1))} disabled={i === 0}>
                      ↑
                    </button>
                    <button
                      type="button"
                      className="a-icon"
                      title="Move down"
                      onClick={() => onChange(move(items, i, i + 1))}
                      disabled={i === items.length - 1}
                    >
                      ↓
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="a-icon a-icon-danger"
                  title="Delete"
                  onClick={() => {
                    if (window.confirm(`Delete “${title(item) || 'this item'}”? You can undo until you publish.`)) {
                      onChange(items.filter((x) => x.id !== item.id));
                    }
                  }}
                >
                  ✕
                </button>
              </div>
            </div>
            {open && (
              <div className="a-coll-body">
                <FieldsEditor
                  fields={fields}
                  value={item as unknown as Obj}
                  onChange={(v) => onChange(items.map((x) => (x.id === item.id ? (v as unknown as T) : x)))}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
