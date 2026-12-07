-- BLW UFH Alice website: content (draft + published), version history,
-- form submissions, the admin allowlist and the public media bucket.
-- The site only ever uses the publishable key; row-level security decides who may do what.

create schema if not exists private;
grant usage on schema private to anon, authenticated;

-- Who may edit the site. Admins sign in with Supabase Auth; their email must be listed here.
create table if not exists public.admins (
  email text primary key check (email = lower(email)),
  added_at timestamptz not null default now(),
  added_by text
);

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admins a
    where a.email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function private.is_admin() from public;
grant execute on function private.is_admin() to anon, authenticated;

-- The whole site is one JSON document in two stages.
create table if not exists public.site_content (
  stage text primary key check (stage in ('draft', 'published')),
  content jsonb not null check (jsonb_typeof(content) = 'object'),
  updated_at timestamptz not null default now(),
  updated_by text
);

create table if not exists public.site_versions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  note text,
  published_by text,
  content jsonb not null
);
create index if not exists site_versions_created_at_idx on public.site_versions (created_at desc);

create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('visit', 'prayer', 'contact')),
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 8000),
  handled boolean not null default false
);
create index if not exists submissions_created_at_idx on public.submissions (created_at desc);

alter table public.admins enable row level security;
alter table public.site_content enable row level security;
alter table public.site_versions enable row level security;
alter table public.submissions enable row level security;

-- admins
create policy "Admins see the team" on public.admins
  for select to authenticated using ((select private.is_admin()));
create policy "Admins add team members" on public.admins
  for insert to authenticated with check ((select private.is_admin()));
create policy "Admins remove team members" on public.admins
  for delete to authenticated using ((select private.is_admin()));

create or replace function private.keep_one_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.admins) then
    raise exception 'At least one admin must remain.';
  end if;
  return null;
end;
$$;
revoke all on function private.keep_one_admin() from public;
drop trigger if exists admins_keep_one on public.admins;
create trigger admins_keep_one after delete on public.admins
  for each statement execute function private.keep_one_admin();

-- site_content: anyone may read the published stage; only admins see or write the draft
create policy "Read published content" on public.site_content
  for select to anon, authenticated
  using (stage = 'published' or (select private.is_admin()));
create policy "Admins create content" on public.site_content
  for insert to authenticated with check ((select private.is_admin()));
create policy "Admins update content" on public.site_content
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- site_versions: admins only
create policy "Admins read versions" on public.site_versions
  for select to authenticated using ((select private.is_admin()));
create policy "Admins add versions" on public.site_versions
  for insert to authenticated with check ((select private.is_admin()));
create policy "Admins trim versions" on public.site_versions
  for delete to authenticated using ((select private.is_admin()));

-- submissions: visitors may send a form; only admins read or manage them
create policy "Visitors send forms" on public.submissions
  for insert to anon, authenticated
  with check (kind in ('visit', 'prayer', 'contact') and handled = false);
create policy "Admins read submissions" on public.submissions
  for select to authenticated using ((select private.is_admin()));
create policy "Admins update submissions" on public.submissions
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Admins delete submissions" on public.submissions
  for delete to authenticated using ((select private.is_admin()));

-- Publish: copy the draft live, keep a version, trim history to 50. Runs as the caller, so RLS applies.
create or replace function public.publish_site(note text default null)
returns timestamptz
language plpgsql
security invoker
set search_path = ''
as $$
declare
  draft jsonb;
  who text := auth.jwt() ->> 'email';
  stamp timestamptz := now();
begin
  if not (select private.is_admin()) then
    raise exception 'Only admins can publish.' using errcode = '42501';
  end if;

  select c.content into draft from public.site_content c where c.stage = 'draft';
  if draft is null then
    raise exception 'There is no draft to publish yet.';
  end if;

  insert into public.site_content (stage, content, updated_at, updated_by)
  values ('published', draft, stamp, who)
  on conflict (stage) do update
    set content = excluded.content, updated_at = excluded.updated_at, updated_by = excluded.updated_by;

  insert into public.site_versions (created_at, note, published_by, content)
  values (stamp, nullif(trim(publish_site.note), ''), who, draft);

  delete from public.site_versions v
  where v.id in (select s.id from public.site_versions s order by s.created_at desc offset 50);

  return stamp;
end;
$$;
revoke execute on function public.publish_site(text) from public, anon;
grant execute on function public.publish_site(text) to authenticated;

-- Media: a public bucket (anyone can view a file by its URL); only admins can list, upload or delete.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 10485760,
        array['image/webp', 'image/jpeg', 'image/png', 'image/gif', 'image/avif'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "Admins list media" on storage.objects
  for select to authenticated using (bucket_id = 'media' and (select private.is_admin()));
create policy "Admins upload media" on storage.objects
  for insert to authenticated with check (bucket_id = 'media' and (select private.is_admin()));
create policy "Admins replace media" on storage.objects
  for update to authenticated
  using (bucket_id = 'media' and (select private.is_admin()))
  with check (bucket_id = 'media' and (select private.is_admin()));
create policy "Admins delete media" on storage.objects
  for delete to authenticated using (bucket_id = 'media' and (select private.is_admin()));
