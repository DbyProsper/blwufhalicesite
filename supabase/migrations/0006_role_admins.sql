-- Leadership roles that come with admin rights.
-- An approved Pastor, Vice Coordinator, Church Administrator or Administration Leader is an admin as soon
-- as they sign in. Only a superadmin can take that away (and give it back), and only a superadmin can add
-- admins by email. Superadmins themselves are unchanged.

------------------------------------------------------------------------------------------
-- Two new church roles
------------------------------------------------------------------------------------------
alter table public.members drop constraint if exists members_church_role_check;
alter table public.members add constraint members_church_role_check check (church_role in (
  'member', 'usher', 'singer', 'technical', 'prayer', 'outreach', 'hospitality',
  'fs-teacher', 'cell-leader', 'dept-leader', 'vice-coordinator', 'church-admin', 'admin-leader', 'pastor'));

-- 'auto' = the role decides; 'revoked' = a superadmin took admin rights away from this person.
alter table public.members add column if not exists admin_access text not null default 'auto'
  check (admin_access in ('auto', 'revoked'));

create or replace function private.role_is_admin(r text)
returns boolean language sql immutable set search_path = '' as $$
  select r in ('pastor', 'vice-coordinator', 'church-admin', 'admin-leader');
$$;

create or replace function private.role_is_leader(r text)
returns boolean language sql immutable set search_path = '' as $$
  select r in ('pastor', 'vice-coordinator', 'church-admin', 'admin-leader', 'dept-leader', 'cell-leader');
$$;

------------------------------------------------------------------------------------------
-- Who counts as an admin: listed by email, or holding an approved admin role that was not revoked
------------------------------------------------------------------------------------------
create or replace function private.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.admins a
    where a.email = lower(coalesce(auth.jwt() ->> 'email', ''))
  ) or exists (
    select 1 from public.members m
    where m.user_id = auth.uid()
      and m.role_status = 'approved'
      and m.admin_access = 'auto'
      and private.role_is_admin(m.church_role)
  );
$$;
revoke all on function private.is_admin() from public;
grant execute on function private.is_admin() to anon, authenticated;

-- Only a superadmin may change admin_access, whichever way the row is written.
create or replace function private.guard_admin_access()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- pg_trigger_depth() > 1: the change comes from the admins-list sync below, which has its own checks.
  if new.admin_access is distinct from old.admin_access and pg_trigger_depth() = 1 and not private.is_super() then
    raise exception 'Only a superadmin can give or take away admin rights.' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists members_guard_admin_access on public.members;
create trigger members_guard_admin_access before update of admin_access on public.members
  for each row execute function private.guard_admin_access();

-- Adding admins by email is now for superadmins only.
drop policy if exists "Admins add team members" on public.admins;
create policy "Superadmins add team members" on public.admins
  for insert to authenticated with check ((select private.is_super()));

------------------------------------------------------------------------------------------
-- Keep the new roles everywhere the senior roles are listed
------------------------------------------------------------------------------------------
do $$
declare
  f regprocedure;
  def text;
begin
  foreach f in array array['public.save_profile(jsonb)'::regprocedure, 'private.set_dept_head(text, uuid)'::regprocedure] loop
    def := pg_get_functiondef(f);
    def := replace(def, '''vice-coordinator'', ''pastor'')', '''vice-coordinator'', ''church-admin'', ''admin-leader'', ''pastor'')');
    def := replace(def, '(''pastor'', ''vice-coordinator'')', '(''pastor'', ''vice-coordinator'', ''church-admin'', ''admin-leader'')');
    execute def;
  end loop;
end;
$$;

------------------------------------------------------------------------------------------
-- The Team page: everyone whose role gives admin rights, and the superadmin switch
------------------------------------------------------------------------------------------
create or replace function public.role_admins()
returns table (member_id uuid, name text, church_role text, admin_access text, email text, has_account boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Only admins can see this.' using errcode = '42501'; end if;
  return query
    select m.id, trim(m.first_name || ' ' || m.surname), m.church_role, m.admin_access,
           coalesce(lower(u.email), ''), m.user_id is not null
    from public.members m
    left join auth.users u on u.id = m.user_id
    where m.role_status = 'approved' and private.role_is_admin(m.church_role)
    order by array_position(array['pastor', 'vice-coordinator', 'church-admin', 'admin-leader'], m.church_role), m.first_name;
end;
$$;

create or replace function public.set_admin_access(p_member uuid, p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  em text;
begin
  if not private.is_super() then
    raise exception 'Only a superadmin can give or take away admin rights.' using errcode = '42501';
  end if;
  select lower(u.email) into em from public.members m join auth.users u on u.id = m.user_id where m.id = p_member;
  if not p_on and em is not null and exists (select 1 from public.admins a where a.email = em and a.super) then
    raise exception 'Remove their superadmin rights first.';
  end if;
  update public.members set admin_access = case when p_on then 'auto' else 'revoked' end, updated_at = now()
  where id = p_member;
  -- Taking rights away also takes them off the email list, so nothing is left behind.
  if not p_on and em is not null then
    delete from public.admins where email = em and not super;
  end if;
end;
$$;

-- Removing someone from the email list also switches off their role's admin rights, and adding them
-- back switches them on, so "Remove" on the Team page always means they lose access.
create or replace function private.admins_sync_access()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.members m
  set admin_access = case when tg_op = 'DELETE' then 'revoked' else 'auto' end, updated_at = now()
  from auth.users u
  where u.id = m.user_id
    and lower(u.email) = case when tg_op = 'DELETE' then old.email else new.email end
    and private.role_is_admin(m.church_role)
    and m.admin_access is distinct from case when tg_op = 'DELETE' then 'revoked' else 'auto' end;
  return null;
end;
$$;
drop trigger if exists admins_sync_access on public.admins;
create trigger admins_sync_access after insert or delete on public.admins
  for each row execute function private.admins_sync_access();

revoke all on function public.role_admins(), public.set_admin_access(uuid, boolean) from public, anon;
grant execute on function public.role_admins(), public.set_admin_access(uuid, boolean) to authenticated;
