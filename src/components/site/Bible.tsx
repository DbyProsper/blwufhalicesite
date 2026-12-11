'use client';

// Read the Bible on the Media page, in KJV, NKJV, NIV, AMP and MSG, one version or several side by side.
// The text comes from Bible Gateway (which is licensed to show these versions), shown inside the site.

import { useEffect, useState } from 'react';
import { cx } from '@/lib/util';
import { Icon } from './icons';

const VERSIONS = [
  { key: 'KJV', name: 'King James Version' },
  { key: 'NKJV', name: 'New King James Version' },
  { key: 'NIV', name: 'New International Version' },
  { key: 'AMP', name: 'Amplified Bible' },
  { key: 'MSG', name: 'The Message' },
] as const;
type Version = (typeof VERSIONS)[number]['key'];

/** Book, and how many chapters it has. */
const BOOKS: [string, number][] = [
  ['Genesis', 50], ['Exodus', 40], ['Leviticus', 27], ['Numbers', 36], ['Deuteronomy', 34], ['Joshua', 24], ['Judges', 21], ['Ruth', 4],
  ['1 Samuel', 31], ['2 Samuel', 24], ['1 Kings', 22], ['2 Kings', 25], ['1 Chronicles', 29], ['2 Chronicles', 36], ['Ezra', 10], ['Nehemiah', 13],
  ['Esther', 10], ['Job', 42], ['Psalms', 150], ['Proverbs', 31], ['Ecclesiastes', 12], ['Song of Songs', 8], ['Isaiah', 66], ['Jeremiah', 52],
  ['Lamentations', 5], ['Ezekiel', 48], ['Daniel', 12], ['Hosea', 14], ['Joel', 3], ['Amos', 9], ['Obadiah', 1], ['Jonah', 4], ['Micah', 7],
  ['Nahum', 3], ['Habakkuk', 3], ['Zephaniah', 3], ['Haggai', 2], ['Zechariah', 14], ['Malachi', 4],
  ['Matthew', 28], ['Mark', 16], ['Luke', 24], ['John', 21], ['Acts', 28], ['Romans', 16], ['1 Corinthians', 16], ['2 Corinthians', 13],
  ['Galatians', 6], ['Ephesians', 6], ['Philippians', 4], ['Colossians', 4], ['1 Thessalonians', 5], ['2 Thessalonians', 3], ['1 Timothy', 6],
  ['2 Timothy', 4], ['Titus', 3], ['Philemon', 1], ['Hebrews', 13], ['James', 5], ['1 Peter', 5], ['2 Peter', 3], ['1 John', 5], ['2 John', 1],
  ['3 John', 1], ['Jude', 1], ['Revelation', 22],
];

const SAVED = 'blw-bible';
type Place = { book: number; chapter: number; versions: Version[] };
const START: Place = { book: 42, chapter: 1, versions: ['KJV'] }; // John 1

export function BibleReader() {
  const [place, setPlace] = useState<Place>(START);
  const [ready, setReady] = useState(false);

  // Pick up where they left off on this device.
  useEffect(() => {
    try {
      const p = JSON.parse(window.localStorage.getItem(SAVED) || 'null') as Place | null;
      if (p && BOOKS[p.book] && p.chapter >= 1 && p.chapter <= BOOKS[p.book][1] && p.versions?.length) setPlace(p);
    } catch {
      /* start at John 1 */
    }
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(SAVED, JSON.stringify(place));
    } catch {
      /* not remembered */
    }
  }, [place, ready]);

  const [bookName, chapters] = BOOKS[place.book];
  const go = (book: number, chapter: number) => setPlace((p) => ({ ...p, book, chapter }));
  const prev = () => (place.chapter > 1 ? go(place.book, place.chapter - 1) : place.book > 0 && go(place.book - 1, BOOKS[place.book - 1][1]));
  const next = () => (place.chapter < chapters ? go(place.book, place.chapter + 1) : place.book < BOOKS.length - 1 && go(place.book + 1, 1));
  const toggle = (v: Version) =>
    setPlace((p) => {
      const on = p.versions.includes(v);
      if (on && p.versions.length === 1) return p; // keep at least one
      const list = on ? p.versions.filter((x) => x !== v) : [...p.versions, v].slice(-3); // up to three side by side
      return { ...p, versions: VERSIONS.map((x) => x.key).filter((k) => list.includes(k)) };
    });

  const src = `https://www.biblegateway.com/passage/?search=${encodeURIComponent(`${bookName} ${place.chapter}`)}&version=${place.versions.join(';')}&interface=print`;
  const label = `${bookName} ${place.chapter} (${place.versions.join(', ')})`;

  return (
    <div className="bible">
      <div className="bible-bar">
        <label className="bible-pick">
          <span className="sr-only">Book</span>
          <select value={place.book} onChange={(e) => go(Number(e.target.value), 1)}>
            <optgroup label="Old Testament">
              {BOOKS.slice(0, 39).map(([b], i) => (
                <option key={b} value={i}>
                  {b}
                </option>
              ))}
            </optgroup>
            <optgroup label="New Testament">
              {BOOKS.slice(39).map(([b], i) => (
                <option key={b} value={i + 39}>
                  {b}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        <label className="bible-pick bible-ch">
          <span className="sr-only">Chapter</span>
          <select value={place.chapter} onChange={(e) => go(place.book, Number(e.target.value))}>
            {Array.from({ length: chapters }, (_, i) => (
              <option key={i} value={i + 1}>
                Chapter {i + 1}
              </option>
            ))}
          </select>
        </label>
        <div className="bible-nav">
          <button type="button" className="icon-btn" onClick={prev} aria-label="Previous chapter" disabled={place.book === 0 && place.chapter === 1}>
            <Icon name="arrow" size={18} className="flip" />
          </button>
          <button type="button" className="icon-btn" onClick={next} aria-label="Next chapter" disabled={place.book === BOOKS.length - 1 && place.chapter === chapters}>
            <Icon name="arrow" size={18} />
          </button>
        </div>
      </div>
      <div className="bible-versions" role="group" aria-label="Versions (choose up to three to compare)">
        {VERSIONS.map((v) => (
          <button
            key={v.key}
            type="button"
            className={cx('chip', place.versions.includes(v.key) && 'is-on')}
            aria-pressed={place.versions.includes(v.key)}
            title={v.name}
            onClick={() => toggle(v.key)}
          >
            {v.key}
          </button>
        ))}
        <span className="muted small">Pick up to three to compare side by side.</span>
      </div>
      <div className="bible-page">
        <p className="muted bible-wait">Opening {label}…</p>
        <iframe key={src} src={src} title={label} referrerPolicy="no-referrer" />
      </div>
    </div>
  );
}
