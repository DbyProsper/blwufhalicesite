'use client';

// Member accounts, attendance and departments all talk to Supabase straight from the browser.
// Row-level security and the SECURITY DEFINER functions in supabase/migrations/0002_church.sql
// decide what each person may read or change.

import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

let client: SupabaseClient | null = null;

/** The shared browser client, or null when the site runs without a database (local mode). */
export function sb(): SupabaseClient | null {
  if (!URL_ || !KEY) return null;
  if (!client) client = createBrowserClient(URL_, KEY);
  return client;
}

export const SUPABASE_PUBLIC_URL = URL_;

export type ChurchRole =
  | 'member'
  | 'usher'
  | 'singer'
  | 'technical'
  | 'prayer'
  | 'outreach'
  | 'hospitality'
  | 'fs-teacher'
  | 'cell-leader'
  | 'dept-leader'
  | 'vice-coordinator'
  | 'church-admin'
  | 'admin-leader'
  | 'pastor';

export const ROLES: { value: ChurchRole; label: string }[] = [
  { value: 'member', label: 'Member' },
  { value: 'usher', label: 'Usher' },
  { value: 'singer', label: 'LoveWorld Singers' },
  { value: 'technical', label: 'Technical team' },
  { value: 'prayer', label: 'Prayer team' },
  { value: 'outreach', label: 'Outreach / evangelism' },
  { value: 'hospitality', label: 'Hospitality' },
  { value: 'fs-teacher', label: 'Foundation School teacher' },
  { value: 'cell-leader', label: 'Cell leader' },
  { value: 'dept-leader', label: 'Department leader' },
  { value: 'vice-coordinator', label: 'Vice Coordinator' },
  { value: 'church-admin', label: 'Church Administrator' },
  { value: 'admin-leader', label: 'Administration Leader' },
  { value: 'pastor', label: 'Pastor / Coordinator' },
];

export const roleLabel = (r: string) => ROLES.find((x) => x.value === r)?.label || r;
export const LEADER_ROLES: string[] = ['pastor', 'vice-coordinator', 'church-admin', 'admin-leader', 'dept-leader', 'cell-leader'];
/** Approved holders of these roles are admins automatically (a superadmin can revoke it). */
export const ADMIN_ROLES: string[] = ['pastor', 'vice-coordinator', 'church-admin', 'admin-leader'];

export const YEARS = ['1st year', '2nd year', '3rd year', '4th year', 'Honours', 'Masters', 'PhD', 'Staff', 'Not a student'];

export const FOUNDATION: { value: string; label: string }[] = [
  { value: 'yes', label: 'Yes, I have graduated' },
  { value: 'in-progress', label: 'I am busy with it' },
  { value: 'no', label: 'Not yet' },
];

export type DeptKey = 'ushers' | 'technical' | 'singers' | 'prayer' | 'outreach' | 'hospitality';
export const DEPTS: { key: DeptKey; name: string; role: ChurchRole }[] = [
  { key: 'ushers', name: 'Ushers', role: 'usher' },
  { key: 'technical', name: 'Technical team', role: 'technical' },
  { key: 'singers', name: 'LoveWorld Singers', role: 'singer' },
  { key: 'prayer', name: 'Prayer team', role: 'prayer' },
  { key: 'outreach', name: 'Outreach', role: 'outreach' },
  { key: 'hospitality', name: 'Hospitality', role: 'hospitality' },
];
export const deptOfRole = (r: string): DeptKey | null => DEPTS.find((d) => d.role === r)?.key ?? null;
export const deptName = (k: string) =>
  DEPTS.find((d) => d.key === k)?.name || ({ outreach: 'Outreach', hospitality: 'Hospitality', leadership: 'Leadership', other: 'Other' } as Record<string, string>)[k] || k;

export type Member = {
  id: string;
  user_id: string | null;
  first_name: string;
  surname: string;
  phone: string;
  whatsapp: string;
  student_email: string;
  personal_email: string;
  residence: string;
  degree: string;
  year_level: string;
  foundation_school: string;
  church_role: ChurchRole;
  role_status: 'approved' | 'pending';
  position: 'pastor' | 'vice' | null;
  lead_dept: DeptKey | null;
  photo: string;
  prefs: Record<string, unknown>;
  followup_status: 'none' | 'to-contact' | 'contacted' | 'settled';
  followup_note: string;
  source: string;
  consent_at: string | null;
  created_at: string;
  updated_at: string;
};

export type MemberOverview = Member & {
  last_attended: string | null;
  first_attended: string | null;
  times_attended: number;
  has_account: boolean;
  account_email: string;
};

export type Department = { key: DeptKey; name: string; leader_member_id: string | null; whatsapp_link: string; intro: string };

export type Favorite = { item_key: string; kind: string; title: string; url: string; image: string; created_at: string };

export const fullName = (m: { first_name: string; surname: string }) => `${m.first_name} ${m.surname}`.trim();

/** Supabase errors carry the message raised in the database function, which is written for people. */
export function errText(e: unknown, fallback = 'Something went wrong. Please try again.') {
  if (e && typeof e === 'object' && 'message' in e && typeof (e as { message: unknown }).message === 'string') {
    const m = (e as { message: string }).message;
    if (/fetch|network/i.test(m)) return 'No connection. Check your internet and try again.';
    return m || fallback;
  }
  return fallback;
}

export function telLink(n: string) {
  const d = (n || '').replace(/[^\d+]/g, '');
  return d ? `tel:${d}` : '';
}

/** Remembers a guest's details on this device so they only type them once. */
const GUEST_KEY = 'blw-guest';
export type Guest = { first_name: string; surname: string; phone: string; residence: string };
export function loadGuest(): Guest | null {
  try {
    const g = JSON.parse(localStorage.getItem(GUEST_KEY) || 'null');
    return g && typeof g.first_name === 'string' ? g : null;
  } catch {
    return null;
  }
}
export function saveGuest(g: Guest) {
  try {
    localStorage.setItem(GUEST_KEY, JSON.stringify(g));
  } catch {}
}

export type DeptHead = { dept: DeptKey; dept_name: string; first_name: string; surname: string; photo: string; whatsapp: string; group_link: string };

let headsCache: { at: number; list: Promise<DeptHead[]> } | null = null;
/** Who heads each department (public: names and photos; numbers only when signed in). */
export function loadDeptHeads(fresh = false): Promise<DeptHead[]> {
  const c = sb();
  if (!c) return Promise.resolve([]);
  if (!fresh && headsCache && Date.now() - headsCache.at < 60_000) return headsCache.list;
  const list = Promise.resolve(c.rpc('dept_heads')).then(({ data }) => (data as DeptHead[]) ?? []);
  headsCache = { at: Date.now(), list };
  return list;
}

export type DeptPost = {
  id: string;
  dept: DeptKey;
  kind: 'event' | 'announcement';
  title: string;
  body: string;
  event_date: string | null;
  event_time: string;
  venue: string;
  audience: 'department' | 'everyone';
  registration: boolean;
  capacity: number;
  question: string;
  created_at: string;
};

/** Signs out on this device and forgets everything kept in the browser, so the next person starts fresh. */
export async function signOutHere(next = '/account') {
  try {
    await sb()?.auth.signOut({ scope: 'local' });
  } catch {}
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith('sb-') || k.startsWith('blw-guest') || k === GUEST_KEY)
      .forEach((k) => localStorage.removeItem(k));
    sessionStorage.clear();
  } catch {}
  window.location.assign(next);
}
