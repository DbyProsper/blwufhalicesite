-- Department heads: one per department, chosen (or approved) by admins only.
-- A head leads exactly one department, can't ask to join another, and posts events and
-- announcements for their team. People who sign up for a department wait for the head's approval;
-- people who sign up as a head wait for an admin's.

------------------------------------------------------------------------------------------
-- Departments: add Outreach and Hospitality (their roles already exist)
------------------------------------------------------------------------------------------
alter table public.departments drop constraint if exists departments_key_check;
alter table public.departments add constraint departments_key_check
  check (key in ('ushers', 'technical', 'singers', 'prayer', 'outreach', 'hospitality'));
insert into public.departments (key, name) values ('outreach', 'Outreach'), ('hospitality', 'Hospitality')
on conflict (key) do nothing;
create unique index if not exists departments_one_head on public.departments (leader_member_id) where leader_member_id is not null;

------------------------------------------------------------------------------------------
-- members.lead_dept: the department someone heads, or asked to head (role pending)
------------------------------------------------------------------------------------------
drop function if exists public.admin_members();
drop view if exists public.member_overview;

alter table public.members add column if not exists lead_dept text
  check (lead_dept is null or lead_dept in ('ushers', 'technical', 'singers', 'prayer', 'outreach', 'hospitality'));

create view public.member_overview with (security_invoker = true) as
select m.*,
  (select max(a.service_date) from public.attendance a where a.member_id = m.id) as last_attended,
  (select min(a.service_date) from public.attendance a where a.member_id = m.id) as first_attended,
  (select count(*) from public.attendance a where a.member_id = m.id)::int as times_attended,
  (u.id is not null) as has_account,
  coalesce(u.email, '') as account_email
from public.members m
left join auth.users u on u.id = m.user_id;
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

-- The approved department of the signed-in person (as a team member), if any.
create or replace function private.my_dept()
returns text language sql stable security definer set search_path = '' as $$
  select private.role_dept(m.church_role) from public.members m
  where m.user_id = auth.uid() and m.role_status = 'approved';
$$;

------------------------------------------------------------------------------------------
-- Choosing a head (admins only). Keeps members.church_role / lead_dept in step.
------------------------------------------------------------------------------------------
create or replace function public.admin_set_dept_head(p_dept text, p_member uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  old_head uuid;
begin
  if not private.is_admin() then raise exception 'Only admins choose department heads.' using errcode = '42501'; end if;
  if private.dept_role(p_dept) is null then raise exception 'Unknown department.'; end if;
  select leader_member_id into old_head from public.departments where key = p_dept;
  if old_head is not distinct from p_member then return; end if;

  -- The previous head of this department steps down.
  if old_head is not null then
    update public.departments set leader_member_id = null where key = p_dept;
    update public.members set church_role = 'member', role_status = 'approved', lead_dept = null, updated_at = now()
    where id = old_head and church_role = 'dept-leader';
  end if;

  if p_member is not null then
    -- A person heads one department at a time.
    update public.departments set leader_member_id = null where leader_member_id = p_member;
    update public.departments set leader_member_id = p_member where key = p_dept;
    update public.members set
      church_role = case when church_role in ('pastor', 'vice-coordinator') then church_role else 'dept-leader' end,
      role_status = 'approved', lead_dept = p_dept, updated_at = now()
    where id = p_member;
    -- Any open request of theirs to join a team is no longer needed.
    update public.join_requests set status = 'declined', read = true
    where member_id = p_member and status = 'new' and role <> 'dept-leader';
    update public.join_requests set status = 'accepted', read = true, handled_by = auth.uid()
    where member_id = p_member and status = 'new' and role = 'dept-leader';
  end if;
end;
$$;
revoke all on function public.admin_set_dept_head(text, uuid) from public, anon;
grant execute on function public.admin_set_dept_head(text, uuid) to authenticated;

-- Only admins may change who leads (through the function above); leaders still edit link and intro.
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

-- Bring existing heads in line.
update public.members m set church_role = case when m.church_role in ('pastor', 'vice-coordinator') then m.church_role else 'dept-leader' end,
  role_status = 'approved', lead_dept = d.key
from public.departments d where d.leader_member_id = m.id;

------------------------------------------------------------------------------------------
-- Public list of heads (names and photos; numbers only for signed-in people)
------------------------------------------------------------------------------------------
create or replace function public.dept_heads()
returns table (dept text, dept_name text, first_name text, surname text, photo text, whatsapp text, group_link text)
language sql stable security definer set search_path = '' as $$
  select d.key, d.name, m.first_name, m.surname, m.photo,
    case when auth.uid() is not null then coalesce(nullif(m.whatsapp, ''), m.phone) else '' end,
    case when private.my_dept() = d.key or private.my_led_dept() = d.key or private.is_admin() then d.whatsapp_link else '' end
  from public.departments d join public.members m on m.id = d.leader_member_id;
$$;
grant execute on function public.dept_heads() to anon, authenticated;

------------------------------------------------------------------------------------------
-- Profiles: department choice and locked roles for heads
------------------------------------------------------------------------------------------
create or replace function public.save_profile(p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  mid uuid;
  existing public.members;
  other public.members;
  new_role text := coalesce(nullif(p ->> 'church_role', ''), 'member');
  want_lead text := nullif(p ->> 'lead_dept', '');
  fname text := private.clean(p ->> 'first_name', 60);
  sname text := private.clean(p ->> 'surname', 60);
  ph text := private.clean(p ->> 'phone', 30);
  heads text;
  status text;
  dept text;
  msg text := 'Chose this role when updating their profile.';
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

  -- A current head keeps their role until an admin changes it.
  select d.key into heads from public.departments d where d.leader_member_id = existing.id;
  if heads is not null then
    new_role := case when existing.church_role in ('pastor', 'vice-coordinator') then existing.church_role else 'dept-leader' end;
    want_lead := heads;
  elsif new_role = 'dept-leader' then
    if want_lead is null or private.dept_role(want_lead) is null then
      raise exception 'Please choose the department you lead.';
    end if;
  else
    want_lead := null;
  end if;

  if heads is not null then
    status := 'approved';
  elsif existing.id is not null and existing.church_role = new_role and existing.lead_dept is not distinct from want_lead then
    status := existing.role_status;
  elsif new_role in ('member', 'fs-teacher') then
    status := 'approved';
  else
    status := 'pending';
  end if;

  if existing.id is null then
    insert into public.members (user_id, first_name, surname, phone, whatsapp, student_email, personal_email,
      residence, degree, year_level, foundation_school, church_role, role_status, lead_dept, source, consent_at)
    values (me, fname, sname, ph,
      private.clean(coalesce(nullif(p ->> 'whatsapp', ''), ph), 30),
      lower(private.clean(p ->> 'student_email', 120)), lower(private.clean(p ->> 'personal_email', 120)),
      private.clean(p ->> 'residence', 80), private.clean(p ->> 'degree', 120), private.clean(p ->> 'year_level', 40),
      coalesce(nullif(p ->> 'foundation_school', ''), ''), new_role, status, want_lead, 'account', now())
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
      church_role = new_role, role_status = status, lead_dept = want_lead,
      consent_at = coalesce(consent_at, now()), updated_at = now()
    where id = existing.id
    returning id into mid;
  end if;

  -- A new role that needs approval becomes a request: team roles go to that department's head,
  -- leadership roles (including department heads) go to the admins.
  if status = 'pending' and (existing.id is null or existing.church_role <> new_role
      or existing.lead_dept is distinct from want_lead or existing.role_status <> 'pending') then
    -- Earlier open requests for a different role are replaced by this one.
    update public.join_requests set status = 'declined', read = true
    where member_id = mid and status = 'new' and message like 'Chose this role%';
    update public.join_requests set status = 'declined', read = true
    where member_id = mid and status = 'new' and message like 'Asked to head%';
    if new_role = 'dept-leader' then
      dept := 'leadership';
      msg := 'Asked to head the ' || (select d.name from public.departments d where d.key = want_lead) || '.';
    else
      dept := coalesce(private.role_dept(new_role), case when private.role_is_leader(new_role) then 'leadership' else 'other' end);
    end if;
    insert into public.join_requests (member_id, dept, role, message) values (mid, dept, new_role, msg);
  end if;
  return mid;
end;
$$;

------------------------------------------------------------------------------------------
-- Joining: heads can't join other teams; approving a head goes through admin_set_dept_head
------------------------------------------------------------------------------------------
create or replace function public.request_join(p_dept text, p_message text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  mid uuid := private.my_member_id();
  led text := private.my_led_dept();
begin
  if mid is null then raise exception 'Please complete your profile first.'; end if;
  if private.dept_role(p_dept) is null then raise exception 'Unknown department.'; end if;
  if led is not null then
    raise exception 'You head the %. An admin must remove you as head before you can join another department.',
      (select d.name from public.departments d where d.key = led);
  end if;
  if exists (select 1 from public.join_requests where member_id = mid and dept = p_dept and status = 'new') then
    raise exception 'You have already asked to join. The head will be in touch.';
  end if;
  insert into public.join_requests (member_id, dept, role, message)
  values (mid, p_dept, private.dept_role(p_dept), private.clean(p_message, 600));
end;
$$;

create or replace function public.handle_join_request(p_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  j public.join_requests;
  m public.members;
begin
  select * into j from public.join_requests where id = p_id;
  if j.id is null then raise exception 'That request no longer exists.'; end if;
  if not (private.is_admin() or (j.dept = private.my_led_dept() and j.dept not in ('leadership', 'other'))) then
    raise exception 'Only an admin or this department''s head can do that.' using errcode = '42501';
  end if;
  select * into m from public.members where id = j.member_id;

  if p_accept and j.role = 'dept-leader' then
    if m.lead_dept is null then raise exception 'They did not say which department they lead. Choose them under Leaders & departments.'; end if;
    perform public.admin_set_dept_head(m.lead_dept, m.id);
    update public.join_requests set status = 'accepted', read = true, handled_by = auth.uid() where id = p_id;
    return;
  end if;

  if p_accept and exists (select 1 from public.departments d where d.leader_member_id = j.member_id) then
    raise exception 'This person heads a department. An admin must remove them as head first.';
  end if;

  update public.join_requests set status = case when p_accept then 'accepted' else 'declined' end,
    read = true, handled_by = auth.uid() where id = p_id;
  if p_accept and j.role <> '' then
    update public.members set church_role = j.role, role_status = 'approved', lead_dept = null, updated_at = now() where id = j.member_id;
  elsif not p_accept then
    update public.members set role_status = 'approved', church_role = 'member', lead_dept = null, updated_at = now()
    where id = j.member_id and church_role = j.role and role_status = 'pending';
  end if;
end;
$$;

------------------------------------------------------------------------------------------
-- Department posts: events (with registration) and announcements from heads
------------------------------------------------------------------------------------------
create table if not exists public.dept_posts (
  id uuid primary key default gen_random_uuid(),
  dept text not null check (dept in ('ushers', 'technical', 'singers', 'prayer', 'outreach', 'hospitality')),
  kind text not null check (kind in ('event', 'announcement')),
  title text not null check (char_length(title) between 1 and 160),
  body text not null default '' check (char_length(body) <= 3000),
  event_date date,
  event_time text not null default '' check (char_length(event_time) <= 40),
  venue text not null default '' check (char_length(venue) <= 120),
  audience text not null default 'department' check (audience in ('department', 'everyone')),
  registration boolean not null default false,
  capacity int not null default 0 check (capacity between 0 and 100000),
  question text not null default '' check (char_length(question) <= 200),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists dept_posts_dept_idx on public.dept_posts (dept, created_at desc);
alter table public.dept_posts enable row level security;

create policy "Anyone sees public department posts" on public.dept_posts
  for select to anon using (audience = 'everyone');
create policy "Department posts: public ones, the team, its head and admins" on public.dept_posts
  for select to authenticated using (
    audience = 'everyone'
    or (select private.is_admin())
    or dept = (select private.my_led_dept())
    or dept = (select private.my_dept())
  );
create policy "Heads and admins add posts" on public.dept_posts
  for insert to authenticated with check ((select private.is_admin()) or dept = (select private.my_led_dept()));
create policy "Heads and admins edit posts" on public.dept_posts
  for update to authenticated
  using ((select private.is_admin()) or dept = (select private.my_led_dept()))
  with check ((select private.is_admin()) or dept = (select private.my_led_dept()));
create policy "Heads and admins remove posts" on public.dept_posts
  for delete to authenticated using ((select private.is_admin()) or dept = (select private.my_led_dept()));

-- p: { event_id, answer?, first_name?, surname?, phone?, consent? }. Department events use event_id 'd:<uuid>'.
create or replace function public.register_event(p jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  eid text := coalesce(p ->> 'event_id', '');
  e jsonb;
  dp public.dept_posts;
  title text;
  edate date;
  cap int;
  taken int;
  closes date;
  today date := (now() at time zone private.site_tz())::date;
  mid uuid;
  n int;
begin
  if eid like 'd:%' then
    begin
      select * into dp from public.dept_posts where id = substr(eid, 3)::uuid and kind = 'event';
    exception when invalid_text_representation then
      raise exception 'That event could not be found.';
    end;
    if dp.id is null then raise exception 'That event could not be found.'; end if;
    if not dp.registration then raise exception 'Registration is not open for this event.'; end if;
    if dp.audience = 'department' and not (private.is_admin() or private.my_led_dept() = dp.dept or private.my_dept() = dp.dept) then
      raise exception 'This event is for the % only.', (select d.name from public.departments d where d.key = dp.dept);
    end if;
    title := dp.title; edate := dp.event_date; cap := dp.capacity; closes := dp.event_date;
  else
    e := private.find_event(eid);
    if e is null then raise exception 'That event could not be found.'; end if;
    if coalesce((e #>> '{registration,enabled}')::boolean, false) is not true then
      raise exception 'Registration is not open for this event.';
    end if;
    title := e ->> 'title'; edate := nullif(e ->> 'date', '')::date;
    closes := coalesce(nullif(e #>> '{registration,closes}', '')::date, edate);
    cap := coalesce(nullif(e #>> '{registration,capacity}', '')::int, 0);
  end if;
  if closes is not null and today > closes then raise exception 'Registration for this event has closed.'; end if;
  select count(*) into taken from public.event_registrations where event_id = eid;
  mid := private.person_for(p, 'event');
  if exists (select 1 from public.event_registrations r where r.member_id = mid and r.event_id = eid) then
    return jsonb_build_object('status', 'already', 'count', taken);
  end if;
  if cap > 0 and taken >= cap then raise exception 'Sorry, this event is full.'; end if;
  insert into public.event_registrations (member_id, event_id, event_title, event_date, answer)
  values (mid, eid, left(title, 160), edate, private.clean(p ->> 'answer', 600))
  on conflict do nothing;
  get diagnostics n = row_count;
  return jsonb_build_object('status', 'registered', 'count', taken + n);
end;
$$;

-- Who registered for a department event: for its head and admins.
create or replace function public.dept_post_registrations(p_post uuid)
returns table (first_name text, surname text, phone text, whatsapp text, residence text, answer text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  d text;
begin
  select dept into d from public.dept_posts where id = p_post;
  if d is null then raise exception 'That event could not be found.'; end if;
  if not (private.is_admin() or private.my_led_dept() = d) then
    raise exception 'Only the department head or an admin can see this.' using errcode = '42501';
  end if;
  return query
    select m.first_name, m.surname, m.phone, m.whatsapp, m.residence, r.answer, r.created_at
    from public.event_registrations r join public.members m on m.id = r.member_id
    where r.event_id = 'd:' || p_post::text
    order by r.created_at;
end;
$$;
revoke all on function public.dept_post_registrations(uuid) from public, anon;
grant execute on function public.dept_post_registrations(uuid) to authenticated;
