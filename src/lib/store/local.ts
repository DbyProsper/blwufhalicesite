// LOCAL mode storage: plain files in ./.data. Good for trying the site and for development.
// On a real server use Supabase (see README) — many hosts wipe local files on each deploy.

import { promises as fs } from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import type { MediaItem, SiteContent, Submission, VersionMeta } from '../types';

const DATA = path.join(process.cwd(), '.data');
const UPLOADS = path.join(DATA, 'uploads');

async function readJson<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await fs.readFile(path.join(DATA, file), 'utf8')) as T;
  } catch {
    return null;
  }
}

async function writeJson(file: string, value: unknown) {
  const full = path.join(DATA, file);
  await fs.mkdir(path.dirname(full), { recursive: true });
  const tmp = `${full}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(value, null, 2), 'utf8');
  await fs.rename(tmp, full);
}

type Stored = { content: SiteContent; updated_at: string; updated_by?: string };

export const local = {
  async read(stage: 'draft' | 'published') {
    return readJson<Stored>(`${stage}.json`);
  },
  async saveDraft(content: SiteContent, by: string) {
    const updated_at = new Date().toISOString();
    await writeJson('draft.json', { content, updated_at, updated_by: by });
    return updated_at;
  },
  async publish(note: string | null, by: string) {
    const draft = await readJson<Stored>('draft.json');
    if (!draft) throw new Error('There is no draft to publish yet.');
    const updated_at = new Date().toISOString();
    await writeJson('published.json', { content: draft.content, updated_at, updated_by: by });
    const id = randomUUID();
    const index = (await readJson<VersionMeta[]>('versions.json')) || [];
    index.unshift({ id, created_at: updated_at, note, published_by: by });
    const keep = index.slice(0, 50);
    for (const old of index.slice(50)) await fs.rm(path.join(DATA, 'versions', `${old.id}.json`), { force: true });
    await writeJson(`versions/${id}.json`, draft.content);
    await writeJson('versions.json', keep);
    return updated_at;
  },
  async versions() {
    return (await readJson<VersionMeta[]>('versions.json')) || [];
  },
  async version(id: string) {
    if (!/^[\w-]+$/.test(id)) return null;
    return readJson<SiteContent>(`versions/${id}.json`);
  },

  async listMedia(): Promise<MediaItem[]> {
    try {
      const names = await fs.readdir(UPLOADS);
      const items = await Promise.all(
        names.map(async (name) => {
          const st = await fs.stat(path.join(UPLOADS, name));
          return { path: name, url: `/media/${name}`, size: st.size, created_at: st.mtime.toISOString() };
        }),
      );
      return items.sort((a, b) => b.created_at.localeCompare(a.created_at));
    } catch {
      return [];
    }
  },
  async upload(name: string, bytes: Uint8Array): Promise<MediaItem> {
    await fs.mkdir(UPLOADS, { recursive: true });
    await fs.writeFile(path.join(UPLOADS, name), bytes);
    return { path: name, url: `/media/${name}`, size: bytes.length, created_at: new Date().toISOString() };
  },
  async removeMedia(name: string) {
    if (!/^[\w.-]+$/.test(name)) throw new Error('Bad file name');
    await fs.rm(path.join(UPLOADS, name), { force: true });
  },
  async readMedia(name: string) {
    if (!/^[\w.-]+$/.test(name)) return null;
    try {
      return await fs.readFile(path.join(UPLOADS, name));
    } catch {
      return null;
    }
  },

  async addSubmission(kind: Submission['kind'], data: Submission['data']) {
    const list = (await readJson<Submission[]>('submissions.json')) || [];
    list.unshift({ id: randomUUID(), created_at: new Date().toISOString(), kind, data, handled: false });
    await writeJson('submissions.json', list.slice(0, 5000));
  },
  async submissions() {
    return (await readJson<Submission[]>('submissions.json')) || [];
  },
  async updateSubmission(id: string, handled: boolean) {
    const list = (await readJson<Submission[]>('submissions.json')) || [];
    await writeJson('submissions.json', list.map((s) => (s.id === id ? { ...s, handled } : s)));
  },
  async deleteSubmission(id: string) {
    const list = (await readJson<Submission[]>('submissions.json')) || [];
    await writeJson('submissions.json', list.filter((s) => s.id !== id));
  },
};
