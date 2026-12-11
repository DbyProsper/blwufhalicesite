// Admin-only storage operations. Every caller must have passed requireAdmin() first.
// In Supabase mode these run as the signed-in admin, so row-level security is the second lock.

import { MEDIA_BUCKET, MODE, SUPABASE_URL } from '../env';
import { seedContent } from '../seed';
import { normalizeContent } from '../util';
import { local } from './local';
import { supabaseForRequest } from '../supabase/server';
import type { MediaItem, SiteContent, Submission, VersionMeta } from '../types';

export type DraftInfo = {
  content: SiteContent;
  updated_at: string | null;
  updated_by: string | null;
  published: SiteContent | null;
  published_at: string | null;
};

export type SaveResult =
  | { ok: true; updated_at: string }
  | { ok: false; conflict: { updated_at: string; updated_by: string | null } };

const publicUrl = (path: string) =>
  `${SUPABASE_URL}/storage/v1/object/public/${MEDIA_BUCKET}/${path.split('/').map(encodeURIComponent).join('/')}`;

export async function getDraftInfo(): Promise<DraftInfo> {
  if (MODE === 'local') {
    const [draft, published] = await Promise.all([local.read('draft'), local.read('published')]);
    const pub = published ? normalizeContent(published.content) : null;
    return {
      content: normalizeContent(draft?.content ?? pub ?? seedContent),
      updated_at: draft?.updated_at ?? null,
      updated_by: draft?.updated_by ?? null,
      published: pub,
      published_at: published?.updated_at ?? null,
    };
  }
  const sb = await supabaseForRequest();
  const { data, error } = await sb.from('site_content').select('stage, content, updated_at, updated_by');
  if (error) throw new Error(error.message);
  const draft = data?.find((r) => r.stage === 'draft');
  const published = data?.find((r) => r.stage === 'published');
  const pub = published ? normalizeContent(published.content) : null;
  return {
    content: normalizeContent(draft?.content ?? pub ?? seedContent),
    updated_at: draft?.updated_at ?? null,
    updated_by: draft?.updated_by ?? null,
    published: pub,
    published_at: published?.updated_at ?? null,
  };
}

export async function saveDraft(content: SiteContent, by: string, base: string | null, force: boolean): Promise<SaveResult> {
  const clean = normalizeContent(content);
  if (MODE === 'local') {
    const current = await local.read('draft');
    if (!force && current && base !== current.updated_at && current.updated_by !== by) {
      return { ok: false, conflict: { updated_at: current.updated_at, updated_by: current.updated_by ?? null } };
    }
    return { ok: true, updated_at: await local.saveDraft(clean, by) };
  }
  const sb = await supabaseForRequest();
  const { data: current } = await sb
    .from('site_content')
    .select('updated_at, updated_by')
    .eq('stage', 'draft')
    .maybeSingle();
  if (!force && current && base !== current.updated_at && current.updated_by !== by) {
    return { ok: false, conflict: { updated_at: current.updated_at, updated_by: current.updated_by } };
  }
  const updated_at = new Date().toISOString();
  const { error } = await sb
    .from('site_content')
    .upsert({ stage: 'draft', content: clean, updated_at, updated_by: by }, { onConflict: 'stage' });
  if (error) throw new Error(error.message);
  return { ok: true, updated_at };
}

export async function publishDraft(note: string | null, by: string): Promise<string> {
  if (MODE === 'local') return local.publish(note, by);
  const sb = await supabaseForRequest();
  const { data, error } = await sb.rpc('publish_site', { note });
  if (error) throw new Error(error.message);
  return String(data);
}

export async function listVersions(): Promise<VersionMeta[]> {
  if (MODE === 'local') return local.versions();
  const sb = await supabaseForRequest();
  const { data, error } = await sb
    .from('site_versions')
    .select('id, created_at, note, published_by')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function getVersion(id: string): Promise<SiteContent | null> {
  if (MODE === 'local') {
    const v = await local.version(id);
    return v ? normalizeContent(v) : null;
  }
  const sb = await supabaseForRequest();
  const { data, error } = await sb.from('site_versions').select('content').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? normalizeContent(data.content) : null;
}

export async function listMedia(): Promise<MediaItem[]> {
  if (MODE === 'local') return local.listMedia();
  const sb = await supabaseForRequest();
  const { data, error } = await sb.storage
    .from(MEDIA_BUCKET)
    .list('', { limit: 1000, sortBy: { column: 'created_at', order: 'desc' } });
  if (error) throw new Error(error.message);
  return (data ?? [])
    .filter((f) => f.id && !f.name.startsWith('.'))
    .map((f) => ({
      path: f.name,
      url: publicUrl(f.name),
      size: Number((f.metadata as { size?: number } | null)?.size ?? 0),
      created_at: f.created_at ?? '',
    }));
}

export async function uploadMedia(name: string, bytes: Uint8Array, type: string): Promise<MediaItem> {
  if (MODE === 'local') return local.upload(name, bytes);
  const sb = await supabaseForRequest();
  const { error } = await sb.storage
    .from(MEDIA_BUCKET)
    .upload(name, bytes, { contentType: type, cacheControl: '31536000', upsert: false });
  if (error) throw new Error(error.message);
  return { path: name, url: publicUrl(name), size: bytes.length, created_at: new Date().toISOString() };
}

export async function deleteMedia(path: string) {
  if (MODE === 'local') return local.removeMedia(path);
  const sb = await supabaseForRequest();
  const { error } = await sb.storage.from(MEDIA_BUCKET).remove([path]);
  if (error) throw new Error(error.message);
}

export async function listSubmissions(): Promise<Submission[]> {
  if (MODE === 'local') return local.submissions();
  const sb = await supabaseForRequest();
  const { data, error } = await sb
    .from('submissions')
    .select('id, created_at, kind, data, handled')
    .order('created_at', { ascending: false })
    .limit(1000);
  if (error) throw new Error(error.message);
  return (data ?? []) as Submission[];
}

export async function setSubmissionHandled(id: string, handled: boolean) {
  if (MODE === 'local') return local.updateSubmission(id, handled);
  const sb = await supabaseForRequest();
  const { error } = await sb.from('submissions').update({ handled }).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function deleteSubmission(id: string) {
  if (MODE === 'local') return local.deleteSubmission(id);
  const sb = await supabaseForRequest();
  const { error } = await sb.from('submissions').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export type AdminRow = { email: string; added_at: string; added_by: string | null; super: boolean };

export async function listAdmins(): Promise<AdminRow[]> {
  if (MODE === 'local') return [];
  const sb = await supabaseForRequest();
  const { data, error } = await sb.from('admins').select('email, added_at, added_by, super').order('added_at');
  if (error) throw new Error(error.message);
  return data ?? [];
}

export type RoleAdminRow = { member_id: string; name: string; church_role: string; admin_access: 'auto' | 'revoked'; email: string; has_account: boolean };

/** Approved Pastor, Vice Coordinator, Church Administrator and Administration Leader: admins by role. */
export async function listRoleAdmins(): Promise<RoleAdminRow[]> {
  if (MODE === 'local') return [];
  const sb = await supabaseForRequest();
  const { data, error } = await sb.rpc('role_admins');
  if (error) throw new Error(error.message);
  return (data as RoleAdminRow[]) ?? [];
}

export async function setRoleAdminAccess(memberId: string, on: boolean) {
  if (MODE === 'local') throw new Error('Team members need Supabase mode.');
  const sb = await supabaseForRequest();
  const { error } = await sb.rpc('set_admin_access', { p_member: memberId, p_on: on });
  if (error) throw new Error(error.message);
}

export async function addAdmin(email: string, by: string) {
  if (MODE === 'local') throw new Error('Team members need Supabase mode.');
  const sb = await supabaseForRequest();
  const { error } = await sb.from('admins').insert({ email: email.trim().toLowerCase(), added_by: by });
  if (error) {
    if (error.code === '23505') throw new Error('That email is already an admin.');
    if (error.code === '42501' || /row-level security/i.test(error.message)) throw new Error('Only a superadmin can add admins.');
    throw new Error(error.message);
  }
}

export async function removeAdmin(email: string) {
  if (MODE === 'local') throw new Error('Team members need Supabase mode.');
  const sb = await supabaseForRequest();
  const { data, error } = await sb.from('admins').delete().eq('email', email).select('email');
  if (error) throw new Error(/super/i.test(error.message) ? 'At least one superadmin must remain.' : error.message);
  if (!data?.length) throw new Error('Only a superadmin can remove admins.');
}

export async function setSuper(email: string, value: boolean) {
  if (MODE === 'local') throw new Error('Team members need Supabase mode.');
  const sb = await supabaseForRequest();
  const { data, error } = await sb.from('admins').update({ super: value }).eq('email', email).select('email');
  if (error) throw new Error(/super/i.test(error.message) ? 'At least one superadmin must remain.' : error.message);
  if (!data?.length) throw new Error('Only a superadmin can change this.');
}
