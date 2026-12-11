'use client';

// Who is signed in, their church profile, what they lead and what they saved.
// Every page can read it with useMember(); it loads once and follows sign-in changes.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { type DeptKey, type Favorite, type Member, deptOfRole, sb } from '@/lib/members';

type Ctx = {
  ready: boolean;
  enabled: boolean; // false when the site runs without a database
  userId: string | null;
  email: string;
  member: Member | null;
  isAdmin: boolean;
  ledDept: DeptKey | null;
  myDept: DeptKey | null;
  /** The department they asked to join or head, while they wait for approval. */
  pendingDept: DeptKey | null;
  /** How many services their attendance was recorded for. */
  attended: number;
  /**
   * Not a first-time visitor: they have a role beyond "member", serve in or lead a department,
   * asked to, or attended at least once. "I'm new here" is hidden for them.
   */
  returning: boolean;
  favorites: Favorite[];
  refresh: () => Promise<void>;
  isSaved: (key: string) => boolean;
  toggleSave: (f: Omit<Favorite, 'created_at'>) => Promise<boolean>;
  savePrefs: (p: Record<string, unknown>) => Promise<void>;
};

const MemberCtx = createContext<Ctx>({
  ready: false,
  enabled: false,
  userId: null,
  email: '',
  member: null,
  isAdmin: false,
  ledDept: null,
  myDept: null,
  pendingDept: null,
  attended: 0,
  returning: false,
  favorites: [],
  refresh: async () => {},
  isSaved: () => false,
  toggleSave: async () => false,
  savePrefs: async () => {},
});

export const useMember = () => useContext(MemberCtx);

export function MemberProvider({ children }: { children: ReactNode }) {
  const client = sb();
  const [ready, setReady] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [member, setMember] = useState<Member | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [ledDept, setLedDept] = useState<DeptKey | null>(null);
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [attended, setAttended] = useState(0);

  const load = useCallback(
    async (uid: string | null) => {
      if (!client || !uid) {
        setMember(null);
        setIsAdmin(false);
        setLedDept(null);
        setFavorites([]);
        setAttended(0);
        setReady(true);
        return;
      }
      // If an admin set this person's email as a department head, this makes them the head.
      await client.rpc('claim_my_role').then(
        () => undefined,
        () => undefined,
      );
      const [m, a, f] = await Promise.all([
        client.from('members').select('*').eq('user_id', uid).maybeSingle(),
        client.from('admins').select('email').limit(1),
        client.from('favorites').select('item_key, kind, title, url, image, created_at').order('created_at', { ascending: false }),
      ]);
      const me = (m.data as Member | null) ?? null;
      setMember(me);
      setIsAdmin(!!a.data?.length);
      setFavorites((f.data as Favorite[]) ?? []);
      if (me) {
        const [d, att] = await Promise.all([
          client.from('departments').select('key').eq('leader_member_id', me.id).maybeSingle(),
          client.from('attendance').select('id', { count: 'exact', head: true }).eq('member_id', me.id),
        ]);
        setLedDept((d.data?.key as DeptKey) ?? null);
        setAttended(att.count ?? 0);
        // Keep the theme they chose on every device.
        const theme = me.prefs?.theme;
        if ((theme === 'light' || theme === 'dark') && document.documentElement.dataset.theme !== theme) {
          document.documentElement.dataset.theme = theme;
          try {
            localStorage.setItem('blw-theme', theme);
          } catch {}
        }
      } else {
        setLedDept(null);
        setAttended(0);
      }
      setReady(true);
    },
    [client],
  );

  useEffect(() => {
    if (!client) {
      setReady(true);
      return;
    }
    let alive = true;
    client.auth.getSession().then(({ data }) => {
      if (!alive) return;
      const u = data.session?.user ?? null;
      setUserId(u?.id ?? null);
      setEmail(u?.email ?? '');
      void load(u?.id ?? null);
    });
    const { data: sub } = client.auth.onAuthStateChange((event, session) => {
      if (event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') return;
      const u = session?.user ?? null;
      setUserId(u?.id ?? null);
      setEmail(u?.email ?? '');
      void load(u?.id ?? null);
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [client, load]);

  const refresh = useCallback(() => load(userId), [load, userId]);
  const savedKeys = useMemo(() => new Set(favorites.map((f) => f.item_key)), [favorites]);

  const toggleSave = useCallback(
    async (f: Omit<Favorite, 'created_at'>) => {
      if (!client || !userId) return false;
      if (savedKeys.has(f.item_key)) {
        setFavorites((cur) => cur.filter((x) => x.item_key !== f.item_key));
        await client.from('favorites').delete().eq('item_key', f.item_key);
        return false;
      }
      setFavorites((cur) => [{ ...f, created_at: new Date().toISOString() }, ...cur]);
      await client.from('favorites').upsert({ ...f, user_id: userId });
      return true;
    },
    [client, userId, savedKeys],
  );

  const savePrefs = useCallback(
    async (p: Record<string, unknown>) => {
      if (!client || !member) return;
      setMember((m) => (m ? { ...m, prefs: { ...m.prefs, ...p } } : m));
      await client.rpc('save_prefs', { p });
    },
    [client, member],
  );

  const value = useMemo<Ctx>(
    () => ({
      attended,
      returning:
        !!member &&
        (attended > 0 || !!ledDept || isAdmin || member.church_role !== 'member' || !!member.lead_dept || !!member.position),
      ready,
      enabled: !!client,
      userId,
      email,
      member,
      isAdmin,
      ledDept,
      myDept: member && member.role_status === 'approved' ? deptOfRole(member.church_role) : null,
      pendingDept:
        member && member.role_status === 'pending'
          ? member.church_role === 'dept-leader'
            ? member.lead_dept
            : deptOfRole(member.church_role)
          : null,
      favorites,
      refresh,
      isSaved: (k) => savedKeys.has(k),
      toggleSave,
      savePrefs,
    }),
    [attended, ready, client, userId, email, member, isAdmin, ledDept, favorites, refresh, savedKeys, toggleSave, savePrefs],
  );

  return <MemberCtx.Provider value={value}>{children}</MemberCtx.Provider>;
}
