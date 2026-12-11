-- Department heads, part 2.
-- * save_profile: fix "column reference status is ambiguous" (a variable shared the column's name).
-- * An admin who picks a department to head is made its head straight away.
-- * Admins can give a head's email address; when that person signs in (or creates an account)
--   with that email, they become the head with no further steps.
-- * One department per person: join requests are refused while you serve in, head or wait
--   for another department, and members can leave their department.

-- Head emails are private: only admins can read them (departments is readable by every member).
create table if not exists public.dept_head_emails (
  dept text primary key references public.departments(key) on delete cascade,
  email text not null unique,
  created_at timestamptz not null default now()
);
alter table public.dept_head_emails enable row level security;
drop policy if exists "Admins see head emails" on public.dept_head_emails;
create policy "Admins see head emails" on public.dept_head_emails for select to authenticated
  using ((select private.is_admin()));

-- The one place that makes someone a department head. Callers check who may do it.
create or replace function private.set_dept_head(p_dept text, p_member uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  old_head uuid;
begin
  if private.dept_role(p_dept) is null then raise exception 'Unknown department.'; end if;
  select leader_member_id into old_head from public.departments where key = p_dept;
  if old_head is not distinct from p_member then
    if p_member is not null then
      update public.members set role_status = 'approved', lead_dept = p_dept,
        church_role = case when church_role in ('pastor', 'vice-coordinator') then church_role else 'dept-leader' end
      where id = p_member and (lead_dept is distinct from p_dept or role_status <> 'approved');
    end if;
    return;
  end if;
  if old_head is not null then
    update public.departments set leader_member_id = null where key = p_dept;
    update public.members set church_role = 'member', role_status = 'approved', lead_dept = null, updated_at = now()
    where id = old_head and church_role = 'dept-leader';
  end if;
  if p_member is not null then
    update public.departments set leader_member_id = null where leader_member_id = p_member;
    update public.departments set leader_member_id = p_member where key = p_dept;
    update public.members set
      church_role = case when church_role in ('pastor', 'vice-coordinator') then church_role else 'dept-leader' end,
      role_status = 'approved', lead_dept = p_dept, updated_at = now()
    where id = p_member;
    update public.join_requests set status = 'declined', read = true
    where member_id = p_member and status = 'new' and role <> 'dept-leader';
    update public.join_requests set status = 'accepted', read = true, handled_by = auth.uid()
    where member_id = p_member and status = 'new' and role = 'dept-leader';
  end if;
end;
$$;
revoke all on function private.set_dept_head(text, uuid) from public, anon, authenticated;

create or replace function public.admin_set_dept_head(p_dept text, p_member uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Only admins choose department heads.' using errcode = '42501'; end if;
  perform private.set_dept_head(p_dept, p_member);
end;
$$;

-- The confirmed email of a member's account, if they have one.
create or replace function private.member_email(p_member uuid)
returns text language sql stable security definer set search_path = '' as $$
  select lower(u.email) from public.members m join auth.users u on u.id = m.user_id
  where m.id = p_member and u.email_confirmed_at is not null;
$$;
revoke all on function private.member_email(uuid) from public, anon, authenticated;

-- Admins: the head's email. If that person already has an account, they become head now.
create or replace function public.admin_set_dept_head_email(p_dept text, p_email text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  e text := lower(trim(coalesce(p_email, '')));
  mid uuid;
begin
  if not private.is_admin() then raise exception 'Only admins choose department heads.' using errcode = '42501'; end if;
  if private.dept_role(p_dept) is null then raise exception 'Unknown department.'; end if;
  if e <> '' and e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Please enter a valid email address.'; end if;
  if e <> '' and exists (select 1 from public.dept_head_emails where email = e and dept <> p_dept) then
    raise exception 'That email is already set for another department.';
  end if;
  delete from public.dept_head_emails where dept = p_dept;
  if e = '' then return 'cleared'; end if;
  insert into public.dept_head_emails (dept, email) values (p_dept, e);
  select m.id into mid from public.members m join auth.users u on u.id = m.user_id
  where lower(u.email) = e and u.email_confirmed_at is not null limit 1;
  if mid is not null then
    perform private.set_dept_head(p_dept, mid);
    return 'assigned';
  end if;
  return 'waiting';
end;
$$;
grant execute on function public.admin_set_dept_head_email(text, text) to authenticated;

-- Called when someone signs in: if an admin gave their email for a department, make them its head.
create or replace function public.claim_my_role()
returns text language plpgsql security definer set search_path = '' as $$
declare
  mid uuid := private.my_member_id();
  e text;
  d text;
begin
  if mid is null then return null; end if;
  e := private.member_email(mid);
  if e is null or e = '' then return null; end if;
  select h.dept into d from public.dept_head_emails h join public.departments dp on dp.key = h.dept
  where h.email = e and dp.leader_member_id is distinct from mid limit 1;
  if d is null then return null; end if;
  perform private.set_dept_head(d, mid);
  return d;
end;
$$;
grant execute on function public.claim_my_role() to authenticated;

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
  v_heads text;
  v_status text;
  v_dept text;
  v_msg text := 'Chose this role when updating their profile.';
  v_admin boolean := private.is_admin();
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

  select d.key into v_heads from public.departments d where d.leader_member_id = existing.id;
  if v_heads is not null and not (v_admin and new_role = 'dept-leader' and want_lead is not null) then
    -- Heads keep their role; only an admin moves them.
    new_role := case when existing.church_role in ('pastor', 'vice-coordinator') then existing.church_role else 'dept-leader' end;
    want_lead := v_heads;
  elsif new_role = 'dept-leader' then
    if want_lead is null or private.dept_role(want_lead) is null then
      raise exception 'Please choose the department you lead.';
    end if;
    if exists (select 1 from public.departments d where d.key = want_lead and d.leader_member_id is not null
               and d.leader_member_id is distinct from existing.id) and not v_admin then
      raise exception 'The % already has a head. Ask an admin if this should change.', (select d.name from public.departments d where d.key = want_lead);
    end if;
  else
    want_lead := null;
  end if;

  if v_heads is not null and want_lead = v_heads then
    v_status := 'approved';
  elsif v_admin and new_role = 'dept-leader' then
    v_status := 'approved';
  elsif existing.id is not null and existing.church_role = new_role and existing.lead_dept is not distinct from want_lead then
    v_status := existing.role_status;
  elsif new_role in ('member', 'fs-teacher') then
    v_status := 'approved';
  else
    v_status := 'pending';
  end if;

  if existing.id is null then
    insert into public.members (user_id, first_name, surname, phone, whatsapp, student_email, personal_email,
      residence, degree, year_level, foundation_school, church_role, role_status, lead_dept, source, consent_at)
    values (me, fname, sname, ph,
      private.clean(coalesce(nullif(p ->> 'whatsapp', ''), ph), 30),
      lower(private.clean(p ->> 'student_email', 120)), lower(private.clean(p ->> 'personal_email', 120)),
      private.clean(p ->> 'residence', 80), private.clean(p ->> 'degree', 120), private.clean(p ->> 'year_level', 40),
      coalesce(nullif(p ->> 'foundation_school', ''), ''), new_role, v_status, want_lead, 'account', now())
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
      church_role = new_role, role_status = v_status, lead_dept = want_lead,
      consent_at = coalesce(consent_at, now()), updated_at = now()
    where id = existing.id
    returning id into mid;
  end if;

  -- An admin who says they head a department becomes its head now.
  if v_admin and new_role = 'dept-leader' and want_lead is not null
     and not exists (select 1 from public.departments d where d.key = want_lead and d.leader_member_id = mid) then
    perform private.set_dept_head(want_lead, mid);
  end if;

  if v_status = 'pending' and (existing.id is null or existing.church_role <> new_role
      or existing.lead_dept is distinct from want_lead or existing.role_status <> 'pending') then
    update public.join_requests jr set status = 'declined', read = true
    where jr.member_id = mid and jr.status = 'new' and jr.message like 'Chose this role%';
    update public.join_requests jr set status = 'declined', read = true
    where jr.member_id = mid and jr.status = 'new' and jr.message like 'Asked to head%';
    if new_role = 'dept-leader' then
      v_dept := 'leadership';
      v_msg := 'Asked to head the ' || (select d.name from public.departments d where d.key = want_lead) || '.';
    else
      v_dept := coalesce(private.role_dept(new_role), case when private.role_is_leader(new_role) then 'leadership' else 'other' end);
    end if;
    insert into public.join_requests (member_id, dept, role, message) values (mid, v_dept, new_role, v_msg);
  end if;

  -- A head's email set by an admin wins over whatever they chose.
  perform public.claim_my_role();
  return mid;
end;
$$;

-- One department at a time.
create or replace function public.request_join(p_dept text, p_message text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  mid uuid := private.my_member_id();
  led text := private.my_led_dept();
  m public.members;
  cur text;
  open_dept text;
begin
  if mid is null then raise exception 'Please complete your profile first.'; end if;
  if private.dept_role(p_dept) is null then raise exception 'Unknown department.'; end if;
  if led is not null then
    raise exception 'You head the %. An admin must remove you as head before you can join another department.',
      (select d.name from public.departments d where d.key = led);
  end if;
  select * into m from public.members where id = mid;
  if m.church_role = 'dept-leader' then
    raise exception 'You are a department leader. Choose the department you head in your profile.';
  end if;
  cur := case when m.role_status = 'approved' then private.role_dept(m.church_role) end;
  if cur is not null then
    raise exception 'You serve in the %. Leave it first, then ask to join another.',
      (select d.name from public.departments d where d.key = cur);
  end if;
  select jr.dept into open_dept from public.join_requests jr
  where jr.member_id = mid and jr.status = 'new' and private.dept_role(jr.dept) is not null limit 1;
  if open_dept = p_dept then
    raise exception 'You have already asked to join. The head will be in touch.';
  elsif open_dept is not null then
    raise exception 'You already asked to join the %. Cancel that request first.',
      (select d.name from public.departments d where d.key = open_dept);
  end if;
  insert into public.join_requests (member_id, dept, role, message)
  values (mid, p_dept, private.dept_role(p_dept), private.clean(p_message, 600));
end;
$$;

-- Take back an open request to join a department.
create or replace function public.cancel_join_request(p_dept text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  mid uuid := private.my_member_id();
begin
  if mid is null then raise exception 'Please sign in first.'; end if;
  update public.join_requests set status = 'declined', read = true
  where member_id = mid and dept = p_dept and status = 'new';
  update public.members set church_role = 'member', role_status = 'approved', updated_at = now()
  where id = mid and role_status = 'pending' and private.role_dept(church_role) = p_dept;
end;
$$;
grant execute on function public.cancel_join_request(text) to authenticated;

-- Leave the department you serve in. Heads are moved by an admin instead.
create or replace function public.leave_department()
returns void language plpgsql security definer set search_path = '' as $$
declare
  mid uuid := private.my_member_id();
begin
  if mid is null then raise exception 'Please sign in first.'; end if;
  if private.my_led_dept() is not null then
    raise exception 'You head this department. Ask an admin to choose a new head first.';
  end if;
  update public.members set church_role = 'member', role_status = 'approved', lead_dept = null, updated_at = now()
  where id = mid and private.role_dept(church_role) is not null;
end;
$$;
grant execute on function public.leave_department() to authenticated;

-- Approving a member who already serves elsewhere is refused.
create or replace function public.handle_join_request(p_id uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  j public.join_requests;
  m public.members;
  cur text;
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
  cur := case when m.role_status = 'approved' then private.role_dept(m.church_role) end;
  if p_accept and cur is not null and cur <> j.dept then
    raise exception 'They already serve in the %. They need to leave it first.', (select d.name from public.departments d where d.key = cur);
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
