-- BLW UFH Alice: members, attendance register, RSVPs, event registrations, departments,
-- join requests, saved items, superadmins and 3-year data retention.
-- Visitors and members never write tables directly: they call the functions below, which check
-- everything. Row-level security decides who can read what.

------------------------------------------------------------------------------------------
-- Superadmins: only they can remove admins or make other superadmins.
------------------------------------------------------------------------------------------
alter table public.admins add column if not exists super boolean not null default false;
update public.admins set super = true
where email = (select a.email from public.admins a order by a.added_at limit 1)
  and not exists (select 1 from public.admins b where b.super);

create or replace function private.is_super()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.admins a
    where a.email = lower(coalesce(auth.jwt() ->> 'email', '')) and a.super
  );
$$;
revoke all on function private.is_super() from public;
grant execute on function private.is_super() to anon, authenticated;

drop policy if exists "Admins add team members" on public.admins;
drop policy if exists "Admins remove team members" on public.admins;
create policy "Admins add team members" on public.admins
  for insert to authenticated with check ((select private.is_admin()) and (super = false or (select private.is_super())));
create policy "Superadmins change team members" on public.admins
  for update to authenticated using ((select private.is_super())) with check ((select private.is_super()));
create policy "Superadmins remove team members" on public.admins
  for delete to authenticated using ((select private.is_super()));

create or replace function private.keep_one_admin()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.admins where super) then
    raise exception 'At least one superadmin must remain.';
  end if;
  return null;
end;
$$;
drop trigger if exists admins_keep_one on public.admins;
create trigger admins_keep_one after delete or update on public.admins
  for each statement execute function private.keep_one_admin();

------------------------------------------------------------------------------------------
-- Helpers
------------------------------------------------------------------------------------------
create or replace function private.norm_phone(p text)
returns text language sql immutable set search_path = '' as $$
  select case when d = '' then '' when d like '0%' then '27' || substr(d, 2) else d end
  from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') as d) x;
$$;

-- Which department a church role belongs to (null = none).
create or replace function private.role_dept(r text)
returns text language sql immutable set search_path = '' as $$
  select case r
    when 'usher' then 'ushers'
    when 'singer' then 'singers'
    when 'technical' then 'technical'
    when 'prayer' then 'prayer'
    when 'outreach' then 'outreach'
    when 'hospitality' then 'hospitality'
    else null end;
$$;

create or replace function private.role_is_leader(r text)
returns boolean language sql immutable set search_path = '' as $$
  select r in ('pastor', 'vice-coordinator', 'dept-leader', 'cell-leader');
$$;

create or replace function private.dept_role(d text)
returns text language sql immutable set search_path = '' as $$
  select case d
    when 'ushers' then 'usher' when 'singers' then 'singer' when 'technical' then 'technical'
    when 'prayer' then 'prayer' when 'outreach' then 'outreach' when 'hospitality' then 'hospitality'
    else null end;
$$;

------------------------------------------------------------------------------------------
-- Members: everyone on the register, with or without an account.
------------------------------------------------------------------------------------------
create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users (id) on delete set null,
  first_name text not null check (char_length(first_name) between 1 and 60),
  surname text not null default '' check (char_length(surname) <= 60),
  phone text not null default '' check (char_length(phone) <= 30),
  phone_norm text generated always as (private.norm_phone(phone)) stored,
  whatsapp text not null default '' check (char_length(whatsapp) <= 30),
  student_email text not null default '' check (char_length(student_email) <= 120),
  personal_email text not null default '' check (char_length(personal_email) <= 120),
  residence text not null default '' check (char_length(residence) <= 80),
  degree text not null default '' check (char_length(degree) <= 120),
  year_level text not null default '' check (char_length(year_level) <= 40),
  foundation_school text not null default '' check (foundation_school in ('', 'yes', 'no', 'in-progress')),
  church_role text not null default 'member' check (church_role in (
    'member', 'usher', 'singer', 'technical', 'prayer', 'outreach', 'hospitality',
    'fs-teacher', 'cell-leader', 'dept-leader', 'vice-coordinator', 'pastor')),
  role_status text not null default 'approved' check (role_status in ('approved', 'pending')),
  position text check (position in ('pastor', 'vice')),
  photo text not null default '' check (char_length(photo) <= 500),
  prefs jsonb not null default '{}'::jsonb check (jsonb_typeof(prefs) = 'object' and pg_column_size(prefs) < 4000),
  followup_status text not null default 'none' check (followup_status in ('none', 'to-contact', 'contacted', 'settled')),
  followup_note text not null default '' check (char_length(followup_note) <= 1000),
  source text not null default 'account' check (source in ('account', 'attendance', 'usher', 'rsvp', 'event', 'admin')),
  consent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists members_phone_uniq on public.members (phone_norm) where phone_norm <> '';
create unique index if not exists members_position_uniq on public.members (position) where position is not null;
create index if not exists members_name_idx on public.members (lower(first_name), lower(surname));

create or replace function private.my_member_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select id from public.members where user_id = auth.uid();
$$;

------------------------------------------------------------------------------------------
-- Departments and their leaders (allocated by admins).
------------------------------------------------------------------------------------------
create table if not exists public.departments (
  key text primary key check (key in ('ushers', 'technical', 'singers', 'prayer')),
  name text not null,
  leader_member_id uuid references public.members (id) on delete set null,
  whatsapp_link text not null default '' check (char_length(whatsapp_link) <= 300),
  intro text not null default '' check (char_length(intro) <= 1000)
);
insert into public.departments (key, name) values
  ('ushers', 'Ushers'), ('technical', 'Technical team'), ('singers', 'LoveWorld Singers'), ('prayer', 'Prayer team')
on conflict (key) do nothing;

create or replace function private.my_led_dept()
returns text language sql stable security definer set search_path = '' as $$
  select d.key from public.departments d
  join public.members m on m.id = d.leader_member_id
  where m.user_id = auth.uid()
  limit 1;
$$;

create or replace function private.is_usher()
returns boolean language sql stable security definer set search_path = '' as $$
  select (select private.is_admin())
      or private.my_led_dept() = 'ushers'
      or exists (select 1 from public.members m
                 where m.user_id = auth.uid() and m.church_role = 'usher' and m.role_status = 'approved');
$$;

------------------------------------------------------------------------------------------
-- Attendance, RSVPs, event registrations, join requests, saved items
------------------------------------------------------------------------------------------
create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  service_key text not null check (char_length(service_key) <= 120),
  service_date date not null,
  service_title text not null default '' check (char_length(service_title) <= 120),
  kind text not null default 'gathering' check (kind in ('gathering', 'event', 'other')),
  method text not null default 'self' check (method in ('self', 'guest', 'usher', 'admin')),
  recorded_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (member_id, service_key)
);
create index if not exists attendance_date_idx on public.attendance (service_date desc);
create index if not exists attendance_member_idx on public.attendance (member_id, service_date desc);

create table if not exists public.rsvps (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  gathering_id text not null check (char_length(gathering_id) <= 80),
  gathering_name text not null default '' check (char_length(gathering_name) <= 120),
  service_date date not null,
  kind text not null check (kind in ('attending', 'remind')),
  read boolean not null default false,
  reminded boolean not null default false,
  created_at timestamptz not null default now(),
  unique (member_id, gathering_id, service_date, kind)
);
create index if not exists rsvps_created_idx on public.rsvps (created_at desc);

create table if not exists public.event_registrations (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  event_id text not null check (char_length(event_id) <= 80),
  event_title text not null default '' check (char_length(event_title) <= 160),
  event_date date,
  answer text not null default '' check (char_length(answer) <= 600),
  read boolean not null default false,
  created_at timestamptz not null default now(),
  unique (member_id, event_id)
);
create index if not exists event_reg_created_idx on public.event_registrations (created_at desc);

create table if not exists public.join_requests (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members (id) on delete cascade,
  dept text not null check (dept in ('ushers', 'technical', 'singers', 'prayer', 'outreach', 'hospitality', 'leadership', 'other')),
  role text not null default '' check (char_length(role) <= 40),
  message text not null default '' check (char_length(message) <= 600),
  status text not null default 'new' check (status in ('new', 'accepted', 'declined')),
  read boolean not null default false,
  handled_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists join_requests_created_idx on public.join_requests (created_at desc);

create table if not exists public.favorites (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_key text not null check (char_length(item_key) <= 200),
  kind text not null default 'media' check (char_length(kind) <= 30),
  title text not null default '' check (char_length(title) <= 200),
  url text not null default '' check (char_length(url) <= 600),
  image text not null default '' check (char_length(image) <= 600),
  created_at timestamptz not null default now(),
  primary key (user_id, item_key)
);

------------------------------------------------------------------------------------------
-- Row-level security
------------------------------------------------------------------------------------------
alter table public.members enable row level security;
alter table public.departments enable row level security;
alter table public.attendance enable row level security;
alter table public.rsvps enable row level security;
alter table public.event_registrations enable row level security;
alter table public.join_requests enable row level security;
alter table public.favorites enable row level security;

create policy "Members see themselves; admins and their department leader see them" on public.members
  for select to authenticated using (
    user_id = (select auth.uid())
    or (select private.is_admin())
    or (private.role_dept(church_role) is not null and private.role_dept(church_role) = (select private.my_led_dept()))
    or exists (select 1 from public.join_requests j where j.member_id = members.id and j.dept = (select private.my_led_dept()))
  );
create policy "Admins add people" on public.members
  for insert to authenticated with check ((select private.is_admin()));
create policy "Admins edit people" on public.members
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Admins remove people" on public.members
  for delete to authenticated using ((select private.is_admin()));

create policy "Signed-in people see departments" on public.departments
  for select to authenticated using (true);
create policy "Admins and the leader edit a department" on public.departments
  for update to authenticated
  using ((select private.is_admin()) or key = (select private.my_led_dept()))
  with check ((select private.is_admin()) or key = (select private.my_led_dept()));

-- A department leader may change the WhatsApp link and intro, but not who leads.
create or replace function private.departments_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    new.leader_member_id := old.leader_member_id;
    new.name := old.name;
  end if;
  return new;
end;
$$;
drop trigger if exists departments_guard on public.departments;
create trigger departments_guard before update on public.departments
  for each row execute function private.departments_guard();

create policy "People see their own attendance; admins see all" on public.attendance
  for select to authenticated using (member_id = (select private.my_member_id()) or (select private.is_admin()));
create policy "Admins record attendance" on public.attendance
  for insert to authenticated with check ((select private.is_admin()));
create policy "Admins fix attendance" on public.attendance
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Admins remove attendance" on public.attendance
  for delete to authenticated using ((select private.is_admin()));

create policy "People see their own RSVPs; admins see all" on public.rsvps
  for select to authenticated using (member_id = (select private.my_member_id()) or (select private.is_admin()));
create policy "Admins mark RSVPs read" on public.rsvps
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "People and admins remove RSVPs" on public.rsvps
  for delete to authenticated using (member_id = (select private.my_member_id()) or (select private.is_admin()));

create policy "People see their own registrations; admins see all" on public.event_registrations
  for select to authenticated using (member_id = (select private.my_member_id()) or (select private.is_admin()));
create policy "Admins mark registrations read" on public.event_registrations
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "People and admins remove registrations" on public.event_registrations
  for delete to authenticated using (member_id = (select private.my_member_id()) or (select private.is_admin()));

create policy "Join requests: the person, admins and that department's leader" on public.join_requests
  for select to authenticated using (
    member_id = (select private.my_member_id()) or (select private.is_admin()) or dept = (select private.my_led_dept())
  );
create policy "Admins and the department leader mark requests read" on public.join_requests
  for update to authenticated
  using ((select private.is_admin()) or dept = (select private.my_led_dept()))
  with check ((select private.is_admin()) or dept = (select private.my_led_dept()));
create policy "Admins remove join requests" on public.join_requests
  for delete to authenticated using ((select private.is_admin()));

create policy "People manage their saved items" on public.favorites
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- The prayer team leader handles prayer requests.
create policy "Prayer leader reads prayer requests" on public.submissions
  for select to authenticated using (kind = 'prayer' and (select private.my_led_dept()) = 'prayer');
create policy "Prayer leader updates prayer requests" on public.submissions
  for update to authenticated
  using (kind = 'prayer' and (select private.my_led_dept()) = 'prayer')
  with check (kind = 'prayer' and (select private.my_led_dept()) = 'prayer');

-- One row per person with their attendance summary. Runs with the caller's rights, so RLS applies.
create or replace view public.member_overview with (security_invoker = true) as
select m.*,
  (select max(a.service_date) from public.attendance a where a.member_id = m.id) as last_attended,
  (select min(a.service_date) from public.attendance a where a.member_id = m.id) as first_attended,
  (select count(*) from public.attendance a where a.member_id = m.id)::int as times_attended,
  (u.id is not null) as has_account,
  coalesce(u.email, '') as account_email
from public.members m
left join auth.users u on u.id = m.user_id;
-- auth.users is not readable by the API roles, so expose the view only through this definer wrapper for admins.
revoke all on public.member_overview from anon, authenticated;

create or replace function public.admin_members()
returns setof public.member_overview
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Only admins can see the member list.' using errcode = '42501';
  end if;
  return query select * from public.member_overview order by lower(first_name), lower(surname);
end;
$$;
revoke all on function public.admin_members() from public, anon;
grant execute on function public.admin_members() to authenticated;

------------------------------------------------------------------------------------------
-- Reading the published site (gatherings, events, time zone) from inside the database
------------------------------------------------------------------------------------------
create or replace function private.published()
returns jsonb language sql stable security definer set search_path = '' as $$
  select content from public.site_content where stage = 'published';
$$;

create or replace function private.site_tz()
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select t.name from pg_catalog.pg_timezone_names t where t.name = private.published() #>> '{settings,timeZone}'),
    'Africa/Johannesburg');
$$;

create or replace function private.find_gathering(gid text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select g from jsonb_array_elements(coalesce(private.published() -> 'gatherings', '[]'::jsonb)) g
  where g ->> 'id' = gid and coalesce((g ->> 'hidden')::boolean, false) = false
  limit 1;
$$;

create or replace function private.find_event(eid text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select e from jsonb_array_elements(coalesce(private.published() -> 'events', '[]'::jsonb)) e
  where e ->> 'id' = eid and coalesce((e ->> 'hidden')::boolean, false) = false
  limit 1;
$$;

-- The next date a weekly gathering happens (today if it has not finished yet).
create or replace function private.next_occurrence(g jsonb)
returns date language plpgsql stable security definer set search_path = '' as $$
declare
  local_now timestamp := now() at time zone private.site_tz();
  d date := local_now::date + (((g ->> 'day')::int - extract(dow from local_now)::int + 7) % 7);
  ends timestamp;
begin
  ends := d + coalesce(nullif(g ->> 'time', ''), '00:00')::time
          + make_interval(mins => coalesce((g ->> 'durationMins')::int, 120));
  if d = local_now::date and local_now > ends then d := d + 7; end if;
  return d;
end;
$$;

------------------------------------------------------------------------------------------
-- Finding or adding a person
------------------------------------------------------------------------------------------
create or replace function private.clean(t text, n int)
returns text language sql immutable set search_path = '' as $$
  select left(btrim(regexp_replace(coalesce(t, ''), '[\r\n\t]+', ' ', 'g')), n);
$$;

-- Signed in: their own record (they must have completed their profile).
-- Signed out: found by phone number, or added with the details they gave.
create or replace function private.person_for(p jsonb, src text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  mid uuid;
  fname text := private.clean(p ->> 'first_name', 60);
  sname text := private.clean(p ->> 'surname', 60);
  ph text := private.clean(p ->> 'phone', 30);
begin
  if auth.uid() is not null then
    select id into mid from public.members where user_id = auth.uid();
    if mid is not null then return mid; end if;
    if fname = '' then raise exception 'Please complete your profile first.'; end if;
  end if;
  if fname = '' then raise exception 'Please enter your name.'; end if;
  if length(private.norm_phone(ph)) < 9 then raise exception 'Please enter a valid phone number.'; end if;
  if coalesce((p ->> 'consent')::boolean, false) is not true then
    raise exception 'Please agree to us keeping your details.';
  end if;
  select id into mid from public.members where phone_norm = private.norm_phone(ph);
  if mid is not null then return mid; end if;
  insert into public.members (first_name, surname, phone, whatsapp, residence, source, consent_at)
  values (fname, sname, ph, ph, private.clean(p ->> 'residence', 80), src, now())
  returning id into mid;
  return mid;
end;
$$;

------------------------------------------------------------------------------------------
-- Profiles
------------------------------------------------------------------------------------------
create or replace function public.save_profile(p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  mid uuid;
  existing public.members;
  other public.members;
  new_role text := coalesce(nullif(p ->> 'church_role', ''), 'member');
  fname text := private.clean(p ->> 'first_name', 60);
  sname text := private.clean(p ->> 'surname', 60);
  ph text := private.clean(p ->> 'phone', 30);
  status text;
  dept text;
begin
  if me is null then raise exception 'Please sign in first.'; end if;
  if fname = '' or sname = '' then raise exception 'Please enter your name and surname.'; end if;
  if length(private.norm_phone(ph)) < 9 then raise exception 'Please enter a valid contact number.'; end if;
  if new_role not in ('member', 'usher', 'singer', 'technical', 'prayer', 'outreach', 'hospitality',
                      'fs-teacher', 'cell-leader', 'dept-leader', 'vice-coordinator', 'pastor') then
    raise exception 'Please choose your role at church.';
  end if;

  select * into existing from public.members where user_id = me;
  if existing.id is null then
    if coalesce((p ->> 'consent')::boolean, false) is not true then
      raise exception 'Please agree to us keeping your details.';
    end if;
    -- Already on the register from an earlier visit? Link it, if the name matches.
    select * into other from public.members where phone_norm = private.norm_phone(ph);
    if other.id is not null then
      if other.user_id is not null then
        raise exception 'That number is already used by another account.';
      elsif lower(other.first_name) <> lower(fname) then
        raise exception 'That number is already on our register under another name. Please ask an admin to help.';
      end if;
      existing := other;
    end if;
  elsif existing.phone_norm <> private.norm_phone(ph)
        and exists (select 1 from public.members m where m.phone_norm = private.norm_phone(ph) and m.id <> existing.id) then
    raise exception 'That number is already on our register for someone else.';
  end if;

  if existing.id is not null and existing.church_role = new_role then
    status := existing.role_status;
  elsif new_role = 'member' or new_role = 'fs-teacher' then
    status := 'approved';
  else
    status := 'pending';
  end if;

  if existing.id is null then
    insert into public.members (user_id, first_name, surname, phone, whatsapp, student_email, personal_email,
      residence, degree, year_level, foundation_school, church_role, role_status, source, consent_at)
    values (me, fname, sname, ph,
      private.clean(coalesce(nullif(p ->> 'whatsapp', ''), ph), 30),
      lower(private.clean(p ->> 'student_email', 120)), lower(private.clean(p ->> 'personal_email', 120)),
      private.clean(p ->> 'residence', 80), private.clean(p ->> 'degree', 120), private.clean(p ->> 'year_level', 40),
      coalesce(nullif(p ->> 'foundation_school', ''), ''), new_role, status, 'account', now())
    returning id into mid;
  else
    update public.members set
      user_id = me, first_name = fname, surname = sname, phone = ph,
      whatsapp = private.clean(coalesce(nullif(p ->> 'whatsapp', ''), ph), 30),
      student_email = lower(private.clean(p ->> 'student_email', 120)),
      personal_email = lower(private.clean(p ->> 'personal_email', 120)),
      residence = private.clean(p ->> 'residence', 80), degree = private.clean(p ->> 'degree', 120),
      year_level = private.clean(p ->> 'year_level', 40),
      foundation_school = coalesce(nullif(p ->> 'foundation_school', ''), ''),
      church_role = new_role, role_status = status,
      consent_at = coalesce(consent_at, now()), updated_at = now()
    where id = existing.id
    returning id into mid;
  end if;

  -- A new role that needs approval becomes a join request for that department's leader (or the admins).
  if status = 'pending' and (existing.id is null or existing.church_role <> new_role or existing.role_status <> 'pending') then
    dept := coalesce(private.role_dept(new_role), case when private.role_is_leader(new_role) then 'leadership' else 'other' end);
    if not exists (select 1 from public.join_requests j where j.member_id = mid and j.role = new_role and j.status = 'new') then
      insert into public.join_requests (member_id, dept, role, message) values (mid, dept, new_role, 'Chose this role when updating their profile.');
    end if;
  end if;
  return mid;
end;
$$;

create or replace function public.save_prefs(p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Please sign in first.'; end if;
  if jsonb_typeof(p) <> 'object' or pg_column_size(p) > 3000 then raise exception 'Preferences are too large.'; end if;
  update public.members set prefs = prefs || p, updated_at = now() where user_id = auth.uid();
end;
$$;

create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  em text;
begin
  if me is null then raise exception 'Please sign in first.'; end if;
  select email into em from auth.users where id = me;
  if exists (select 1 from public.admins a where a.email = lower(em) and a.super) then
    raise exception 'A superadmin account cannot be deleted here. Hand over superadmin first.';
  end if;
  delete from public.admins where email = lower(em);
  delete from public.members where user_id = me;
  delete from auth.users where id = me;
end;
$$;

------------------------------------------------------------------------------------------
-- Attendance register
------------------------------------------------------------------------------------------
-- p: { type: 'gathering'|'event', id, first_name?, surname?, phone?, residence?, consent? }
create or replace function public.record_attendance(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  tz text := private.site_tz();
  local_now timestamp := now() at time zone tz;
  today date := (now() at time zone tz)::date;
  g jsonb;
  e jsonb;
  starts timestamp;
  ends timestamp;
  key text;
  title text;
  k text := 'gathering';
  mid uuid;
  n int;
begin
  if p ->> 'type' = 'event' then
    e := private.find_event(p ->> 'id');
    if e is null or coalesce(e ->> 'date', '') = '' then raise exception 'That event could not be found.'; end if;
    if today < (e ->> 'date')::date or today > coalesce(nullif(e ->> 'endDate', '')::date, (e ->> 'date')::date) then
      raise exception 'Attendance for this event opens on the day.';
    end if;
    key := 'e:' || (e ->> 'id') || ':' || today;
    title := e ->> 'title';
    k := 'event';
  else
    g := private.find_gathering(p ->> 'id');
    if g is null then raise exception 'That gathering could not be found.'; end if;
    if (g ->> 'day')::int <> extract(dow from local_now)::int then
      raise exception 'Attendance opens on the day of the gathering.';
    end if;
    starts := today + coalesce(nullif(g ->> 'time', ''), '00:00')::time;
    ends := starts + make_interval(mins => coalesce((g ->> 'durationMins')::int, 120));
    if local_now < starts - interval '60 minutes' or local_now > ends + interval '3 hours' then
      raise exception 'Attendance is open from an hour before until three hours after the gathering.';
    end if;
    key := 'g:' || (g ->> 'id') || ':' || today;
    title := g ->> 'name';
  end if;

  mid := private.person_for(p, 'attendance');
  insert into public.attendance (member_id, service_key, service_date, service_title, kind, method, recorded_by)
  values (mid, key, today, left(title, 120), k, case when auth.uid() is null then 'guest' else 'self' end, auth.uid())
  on conflict (member_id, service_key) do nothing;
  get diagnostics n = row_count;
  return jsonb_build_object('status', case when n = 0 then 'already' else 'recorded' end, 'title', title, 'date', today);
end;
$$;

-- Which services are open for attendance right now (for the "I'm here" button).
create or replace function public.open_services()
returns jsonb language sql stable security definer set search_path = '' as $$
  with t as (select now() at time zone private.site_tz() as local_now)
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select jsonb_build_object('type', 'gathering', 'id', g ->> 'id', 'title', g ->> 'name') as x
    from t, jsonb_array_elements(coalesce(private.published() -> 'gatherings', '[]'::jsonb)) g
    where coalesce((g ->> 'hidden')::boolean, false) = false
      and (g ->> 'day')::int = extract(dow from t.local_now)::int
      and t.local_now between t.local_now::date + coalesce(nullif(g ->> 'time', ''), '00:00')::time - interval '60 minutes'
                          and t.local_now::date + coalesce(nullif(g ->> 'time', ''), '00:00')::time
                              + make_interval(mins => coalesce((g ->> 'durationMins')::int, 120)) + interval '3 hours'
    union all
    select jsonb_build_object('type', 'event', 'id', e ->> 'id', 'title', e ->> 'title')
    from t, jsonb_array_elements(coalesce(private.published() -> 'events', '[]'::jsonb)) e
    where coalesce((e ->> 'hidden')::boolean, false) = false
      and coalesce(e ->> 'date', '') <> ''
      and coalesce((e #>> '{registration,attendance}')::boolean, false)
      and t.local_now::date between (e ->> 'date')::date and coalesce(nullif(e ->> 'endDate', '')::date, (e ->> 'date')::date)
  ) s;
$$;

------------------------------------------------------------------------------------------
-- "I will be there" / "Please remind me"
------------------------------------------------------------------------------------------
-- p: { gathering_id, kind: 'attending'|'remind', first_name?, surname?, phone?, consent? }
-- Signed in: toggles. Returns { on, date }.
create or replace function public.rsvp(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  g jsonb := private.find_gathering(p ->> 'gathering_id');
  d date;
  mid uuid;
  kd text := p ->> 'kind';
  n int;
begin
  if g is null then raise exception 'That gathering could not be found.'; end if;
  if kd not in ('attending', 'remind') then raise exception 'Unknown response.'; end if;
  d := private.next_occurrence(g);
  mid := private.person_for(p, 'rsvp');
  if auth.uid() is not null and coalesce((p ->> 'off')::boolean, false) then
    delete from public.rsvps where member_id = mid and gathering_id = g ->> 'id' and service_date = d and kind = kd;
    return jsonb_build_object('on', false, 'date', d);
  end if;
  insert into public.rsvps (member_id, gathering_id, gathering_name, service_date, kind)
  values (mid, g ->> 'id', left(g ->> 'name', 120), d, kd)
  on conflict do nothing;
  get diagnostics n = row_count;
  return jsonb_build_object('on', true, 'date', d, 'new', n > 0);
end;
$$;

create or replace function public.my_rsvps()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('gathering_id', r.gathering_id, 'kind', r.kind, 'date', r.service_date)), '[]'::jsonb)
  from public.rsvps r
  where r.member_id = private.my_member_id()
    and r.service_date >= (now() at time zone private.site_tz())::date;
$$;

------------------------------------------------------------------------------------------
-- Event registration
------------------------------------------------------------------------------------------
-- p: { event_id, answer?, first_name?, surname?, phone?, consent? }
create or replace function public.register_event(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  e jsonb := private.find_event(p ->> 'event_id');
  cap int;
  taken int;
  closes date;
  today date := (now() at time zone private.site_tz())::date;
  mid uuid;
  n int;
begin
  if e is null then raise exception 'That event could not be found.'; end if;
  if coalesce((e #>> '{registration,enabled}')::boolean, false) is not true then
    raise exception 'Registration is not open for this event.';
  end if;
  closes := coalesce(nullif(e #>> '{registration,closes}', '')::date, nullif(e ->> 'date', '')::date);
  if closes is not null and today > closes then raise exception 'Registration for this event has closed.'; end if;
  cap := coalesce(nullif(e #>> '{registration,capacity}', '')::int, 0);
  select count(*) into taken from public.event_registrations where event_id = e ->> 'id';
  mid := private.person_for(p, 'event');
  if exists (select 1 from public.event_registrations r where r.member_id = mid and r.event_id = e ->> 'id') then
    return jsonb_build_object('status', 'already', 'count', taken);
  end if;
  if cap > 0 and taken >= cap then raise exception 'Sorry, this event is full.'; end if;
  insert into public.event_registrations (member_id, event_id, event_title, event_date, answer)
  values (mid, e ->> 'id', left(e ->> 'title', 160), nullif(e ->> 'date', '')::date, private.clean(p ->> 'answer', 600))
  on conflict do nothing;
  get diagnostics n = row_count;
  return jsonb_build_object('status', 'registered', 'count', taken + n);
end;
$$;

create or replace function public.event_counts()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(event_id, c), '{}'::jsonb)
  from (select event_id, count(*) c from public.event_registrations group by event_id) s;
$$;

create or replace function public.my_registrations()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(r.event_id), '[]'::jsonb) from public.event_registrations r
  where r.member_id = private.my_member_id();
$$;

------------------------------------------------------------------------------------------
-- Departments: join requests
------------------------------------------------------------------------------------------
create or replace function public.request_join(p_dept text, p_message text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  mid uuid := private.my_member_id();
begin
  if mid is null then raise exception 'Please complete your profile first.'; end if;
  if private.dept_role(p_dept) is null then raise exception 'Unknown department.'; end if;
  if exists (select 1 from public.join_requests where member_id = mid and dept = p_dept and status = 'new') then
    raise exception 'You have already asked to join. The leader will be in touch.';
  end if;
  insert into public.join_requests (member_id, dept, role, message)
  values (mid, p_dept, private.dept_role(p_dept), private.clean(p_message, 600));
end;
$$;

create or replace function public.handle_join_request(p_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  j public.join_requests;
begin
  select * into j from public.join_requests where id = p_id;
  if j.id is null then raise exception 'That request no longer exists.'; end if;
  if not (private.is_admin() or (j.dept = private.my_led_dept() and j.dept not in ('leadership', 'other'))) then
    raise exception 'Only an admin or this department''s leader can do that.' using errcode = '42501';
  end if;
  update public.join_requests set status = case when p_accept then 'accepted' else 'declined' end,
    read = true, handled_by = auth.uid() where id = p_id;
  if p_accept and j.role <> '' then
    update public.members set church_role = j.role, role_status = 'approved', updated_at = now() where id = j.member_id;
  elsif not p_accept then
    update public.members set role_status = 'approved', church_role = 'member', updated_at = now()
    where id = j.member_id and church_role = j.role and role_status = 'pending';
  end if;
end;
$$;

------------------------------------------------------------------------------------------
-- Ushers: mark attendance for people without a phone at hand
------------------------------------------------------------------------------------------
create or replace function public.usher_people()
returns table (id uuid, first_name text, surname text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_usher() then raise exception 'Only ushers can see the register.' using errcode = '42501'; end if;
  return query select m.id, m.first_name, m.surname from public.members m order by lower(m.first_name), lower(m.surname);
end;
$$;

create or replace function public.usher_marked(p_key text)
returns setof uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_usher() then raise exception 'Only ushers can see the register.' using errcode = '42501'; end if;
  return query select a.member_id from public.attendance a where a.service_key = p_key;
end;
$$;

-- p: { member_id, key, date, title, kind, present }
create or replace function public.usher_mark(p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  d date := (p ->> 'date')::date;
  today date := (now() at time zone private.site_tz())::date;
begin
  if not private.is_usher() then raise exception 'Only ushers can mark attendance.' using errcode = '42501'; end if;
  if d is null or d > today or d < today - 60 then raise exception 'Choose a date in the last 60 days.'; end if;
  if coalesce(p ->> 'key', '') !~ '^[gex]:[A-Za-z0-9_.-]{1,80}:\d{4}-\d{2}-\d{2}$' then raise exception 'Unknown service.'; end if;
  if coalesce((p ->> 'present')::boolean, true) then
    insert into public.attendance (member_id, service_key, service_date, service_title, kind, method, recorded_by)
    values ((p ->> 'member_id')::uuid, p ->> 'key', d, private.clean(p ->> 'title', 120),
            coalesce(nullif(p ->> 'kind', ''), 'gathering'), 'usher', auth.uid())
    on conflict (member_id, service_key) do nothing;
  else
    delete from public.attendance where member_id = (p ->> 'member_id')::uuid and service_key = p ->> 'key';
  end if;
end;
$$;

create or replace function public.usher_add_person(p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  mid uuid;
  ph text := private.clean(p ->> 'phone', 30);
begin
  if not private.is_usher() then raise exception 'Only ushers can add people.' using errcode = '42501'; end if;
  if private.clean(p ->> 'first_name', 60) = '' then raise exception 'Please enter a name.'; end if;
  if private.norm_phone(ph) <> '' then
    select id into mid from public.members where phone_norm = private.norm_phone(ph);
    if mid is not null then return mid; end if;
  end if;
  insert into public.members (first_name, surname, phone, whatsapp, residence, source, consent_at)
  values (private.clean(p ->> 'first_name', 60), private.clean(p ->> 'surname', 60), ph, ph,
          private.clean(p ->> 'residence', 80), 'usher',
          case when coalesce((p ->> 'consent')::boolean, false) then now() end)
  returning id into mid;
  return mid;
end;
$$;

------------------------------------------------------------------------------------------
-- Admin tools
------------------------------------------------------------------------------------------
-- Pastor / vice coordinator. The pastor also becomes an admin.
create or replace function public.admin_set_position(p_member uuid, p_position text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  em text;
begin
  if not private.is_admin() then raise exception 'Only admins can do that.' using errcode = '42501'; end if;
  if p_position is not null and p_position not in ('pastor', 'vice') then raise exception 'Unknown position.'; end if;
  if p_position is null then
    update public.members set position = null, updated_at = now() where id = p_member;
    return;
  end if;
  update public.members set position = null where position = p_position and id <> p_member;
  update public.members set position = p_position,
    church_role = case p_position when 'pastor' then 'pastor' else 'vice-coordinator' end,
    role_status = 'approved', updated_at = now()
  where id = p_member;
  if p_position = 'pastor' then
    select u.email into em from public.members m join auth.users u on u.id = m.user_id where m.id = p_member;
    if em is null then raise exception 'The pastor needs to create an account first, so they can sign in as an admin.'; end if;
    insert into public.admins (email, added_by) values (lower(em), coalesce(auth.jwt() ->> 'email', 'pastor'))
    on conflict (email) do nothing;
  end if;
end;
$$;

-- Delete people (and their accounts). Admin accounts are never deleted here.
create or replace function public.admin_delete_members(p_ids uuid[])
returns int language plpgsql security definer set search_path = '' as $$
declare
  users uuid[];
  n int;
begin
  if not private.is_admin() then raise exception 'Only admins can delete people.' using errcode = '42501'; end if;
  select array_agg(m.user_id) into users from public.members m
  join auth.users u on u.id = m.user_id
  where m.id = any (p_ids) and not exists (select 1 from public.admins a where a.email = lower(u.email));
  delete from public.members m where m.id = any (p_ids)
    and not exists (select 1 from auth.users u join public.admins a on a.email = lower(u.email) where u.id = m.user_id);
  get diagnostics n = row_count;
  if users is not null then delete from auth.users where id = any (users); end if;
  return n;
end;
$$;

-- Everything the Church analytics page shows, in one call.
create or replace function public.admin_church_stats()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  today date := (now() at time zone private.site_tz())::date;
  out jsonb;
begin
  if not private.is_admin() then raise exception 'Only admins can see analytics.' using errcode = '42501'; end if;
  select jsonb_build_object(
    'today', today,
    'members', (select count(*) from public.members),
    'accounts', (select count(*) from public.members where user_id is not null),
    'new30', (select count(*) from public.members where created_at >= now() - interval '30 days'),
    'active28', (select count(distinct member_id) from public.attendance where service_date > today - 28),
    'prev28', (select count(distinct member_id) from public.attendance where service_date <= today - 28 and service_date > today - 56),
    'followup', (select count(*) from public.members where followup_status = 'to-contact'),
    'pendingRoles', (select count(*) from public.join_requests where status = 'new'),
    'weekly', (
      select coalesce(jsonb_agg(jsonb_build_object('week', w.week, 'visits', coalesce(a.visits, 0), 'people', coalesce(a.people, 0),
                                                   'firsts', coalesce(f.firsts, 0)) order by w.week), '[]'::jsonb)
      from (select (date_trunc('week', today::timestamp) - (i * interval '1 week'))::date as week from generate_series(0, 25) i) w
      left join (select date_trunc('week', service_date::timestamp)::date as week, count(*) visits, count(distinct member_id) people
                 from public.attendance where service_date > today - 190 group by 1) a on a.week = w.week
      left join (select date_trunc('week', first_day::timestamp)::date as week, count(*) firsts
                 from (select member_id, min(service_date) first_day from public.attendance group by member_id) x group by 1) f on f.week = w.week
    ),
    'byService', (
      select coalesce(jsonb_agg(jsonb_build_object('title', title, 'services', services, 'avg', round(visits::numeric / greatest(services, 1), 1)) order by visits desc), '[]'::jsonb)
      from (select service_title as title, count(distinct service_key) services, count(*) visits
            from public.attendance where service_date > today - 84 group by service_title) s
    ),
    'monthlyNew', (
      select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m.month, 'YYYY-MM'), 'count', coalesce(c.n, 0)) order by m.month), '[]'::jsonb)
      from (select (date_trunc('month', today::timestamp) - (i * interval '1 month'))::date as month from generate_series(0, 11) i) m
      left join (select date_trunc('month', created_at at time zone private.site_tz())::date as month, count(*) n
                 from public.members group by 1) c on c.month = m.month
    ),
    'prayer', (
      select coalesce(jsonb_agg(jsonb_build_object('month', to_char(m.month, 'YYYY-MM'), 'count', coalesce(c.n, 0)) order by m.month), '[]'::jsonb)
      from (select (date_trunc('month', today::timestamp) - (i * interval '1 month'))::date as month from generate_series(0, 11) i) m
      left join (select date_trunc('month', created_at at time zone private.site_tz())::date as month, count(*) n
                 from public.submissions where kind = 'prayer' group by 1) c on c.month = m.month
    ),
    'prayerOpen', (select count(*) from public.submissions where kind = 'prayer' and not handled),
    'rsvps', (
      select coalesce(jsonb_agg(jsonb_build_object('date', service_date, 'name', gathering_name, 'said', said,
        'came', (select count(*) from public.attendance a join public.rsvps r2 on r2.member_id = a.member_id
                 where r2.gathering_id = s.gathering_id and r2.service_date = s.service_date and r2.kind = 'attending'
                   and a.service_key = 'g:' || s.gathering_id || ':' || s.service_date)) order by service_date desc), '[]'::jsonb)
      from (select gathering_id, gathering_name, service_date, count(*) said from public.rsvps
            where kind = 'attending' and service_date between today - 56 and today
            group by gathering_id, gathering_name, service_date) s
    ),
    'missing', (
      select coalesce(jsonb_agg(x order by x ->> 'last' desc), '[]'::jsonb) from (
        select jsonb_build_object('id', m.id, 'name', m.first_name || ' ' || m.surname, 'phone', m.phone,
          'whatsapp', m.whatsapp, 'last', max(a.service_date), 'times', count(*)) as x
        from public.members m join public.attendance a on a.member_id = m.id
        where not private.role_is_leader(m.church_role)
        group by m.id
        having max(a.service_date) < today - 21 and max(a.service_date) >= today - 120
        limit 200) s
    ),
    'firstTimers', (
      select coalesce(jsonb_agg(x order by x ->> 'first' desc), '[]'::jsonb) from (
        select jsonb_build_object('id', m.id, 'name', m.first_name || ' ' || m.surname, 'phone', m.phone,
          'whatsapp', m.whatsapp, 'first', min(a.service_date), 'times', count(*)) as x
        from public.members m join public.attendance a on a.member_id = m.id
        group by m.id
        having min(a.service_date) > today - 30
        limit 200) s
    ),
    'foundation', (select jsonb_object_agg(k, n) from (select coalesce(nullif(foundation_school, ''), 'unknown') k, count(*) n from public.members group by 1) s),
    'roles', (select jsonb_object_agg(church_role, n) from (select church_role, count(*) n from public.members group by 1) s),
    'residences', (select coalesce(jsonb_agg(jsonb_build_object('name', r, 'count', n) order by n desc), '[]'::jsonb)
                   from (select coalesce(nullif(residence, ''), 'Not given') r, count(*) n from public.members group by 1 order by 2 desc limit 8) s),
    'years', (select coalesce(jsonb_agg(jsonb_build_object('name', y, 'count', n) order by y), '[]'::jsonb)
              from (select coalesce(nullif(year_level, ''), 'Not given') y, count(*) n from public.members group by 1) s)
  ) into out;
  return out;
end;
$$;

------------------------------------------------------------------------------------------
-- Who may call what
------------------------------------------------------------------------------------------
revoke all on function public.save_profile(jsonb), public.save_prefs(jsonb), public.delete_my_account(),
  public.record_attendance(jsonb), public.open_services(), public.rsvp(jsonb), public.my_rsvps(),
  public.register_event(jsonb), public.event_counts(), public.my_registrations(),
  public.request_join(text, text), public.handle_join_request(uuid, boolean),
  public.usher_people(), public.usher_marked(text), public.usher_mark(jsonb), public.usher_add_person(jsonb),
  public.admin_set_position(uuid, text), public.admin_delete_members(uuid[]), public.admin_church_stats()
  from public, anon;
grant execute on function public.record_attendance(jsonb), public.open_services(), public.rsvp(jsonb),
  public.register_event(jsonb), public.event_counts() to anon, authenticated;
grant execute on function public.save_profile(jsonb), public.save_prefs(jsonb), public.delete_my_account(),
  public.my_rsvps(), public.my_registrations(), public.request_join(text, text), public.handle_join_request(uuid, boolean),
  public.usher_people(), public.usher_marked(text), public.usher_mark(jsonb), public.usher_add_person(jsonb),
  public.admin_set_position(uuid, text), public.admin_delete_members(uuid[]), public.admin_church_stats()
  to authenticated;
revoke all on function private.person_for(jsonb, text), private.published(), private.find_gathering(text),
  private.find_event(text), private.next_occurrence(jsonb), private.my_member_id(), private.my_led_dept(),
  private.is_usher(), private.departments_guard() from public;
grant execute on function private.my_member_id(), private.my_led_dept(), private.is_usher() to anon, authenticated;

------------------------------------------------------------------------------------------
-- Photos and videos: the media bucket now takes videos too (up to 50 MB each).
------------------------------------------------------------------------------------------
update storage.buckets
set file_size_limit = 52428800,
    allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png', 'image/gif', 'image/avif',
                               'video/mp4', 'video/webm', 'video/quicktime']
where id = 'media';

------------------------------------------------------------------------------------------
-- Live alerts for admins
------------------------------------------------------------------------------------------
do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array['rsvps', 'event_registrations', 'join_requests', 'submissions', 'attendance'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

------------------------------------------------------------------------------------------
-- Retention: records older than three years are deleted every night. People are kept;
-- admins remove old members themselves from the Members page.
------------------------------------------------------------------------------------------
create extension if not exists pg_cron;

create or replace function private.purge_old_records()
returns void language sql security definer set search_path = '' as $$
  delete from public.attendance where service_date < (now() - interval '3 years')::date;
  delete from public.rsvps where created_at < now() - interval '3 years';
  delete from public.event_registrations where created_at < now() - interval '3 years';
  delete from public.join_requests where created_at < now() - interval '3 years';
  delete from public.submissions where created_at < now() - interval '3 years';
  delete from public.site_versions where created_at < now() - interval '3 years';
$$;
revoke all on function private.purge_old_records() from public;

select cron.unschedule(jobid) from cron.job where jobname = 'blw-purge-old-records';
select cron.schedule('blw-purge-old-records', '15 1 * * *', 'select private.purge_old_records()');
