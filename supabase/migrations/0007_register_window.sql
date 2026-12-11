-- The attendance register follows the gathering itself: it opens 15 minutes before the start time and
-- closes when the gathering ends (its length as set in the admin, 2 hours if not set, never more than 4).
-- "live" says whether it has actually started, so the site only says "On now" once it has.

create or replace function public.open_services()
returns jsonb language sql stable security definer set search_path = '' as $$
  with t as (select now() at time zone private.site_tz() as local_now),
  occ as (
    select g, (t.local_now::date + coalesce(nullif(g ->> 'time', ''), '00:00')::time) as starts,
           least(greatest(coalesce(nullif(g ->> 'durationMins', '')::int, 120), 15), 240) as mins
    from t
    cross join jsonb_array_elements(coalesce(private.published() -> 'gatherings', '[]'::jsonb)) g
    where coalesce((g ->> 'hidden')::boolean, false) = false
      and (g ->> 'day')::int = extract(dow from t.local_now)::int
  )
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select jsonb_build_object('type', 'gathering', 'id', o.g ->> 'id', 'title', o.g ->> 'name',
                              'live', t.local_now >= o.starts) as x
    from t, occ o
    where t.local_now >= o.starts - interval '15 minutes'
      and t.local_now < o.starts + make_interval(mins => o.mins)
    union all
    select jsonb_build_object('type', 'event', 'id', e ->> 'id', 'title', e ->> 'title', 'live', true)
    from t, jsonb_array_elements(coalesce(private.published() -> 'events', '[]'::jsonb)) e
    where coalesce((e ->> 'hidden')::boolean, false) = false
      and coalesce(e ->> 'date', '') <> ''
      and coalesce((e #>> '{registration,attendance}')::boolean, false)
      and t.local_now::date between (e ->> 'date')::date and coalesce(nullif(e ->> 'endDate', '')::date, (e ->> 'date')::date)
  ) s;
$$;

-- The same window when someone taps "I'm here".
do $$
declare
  def text := pg_get_functiondef('public.record_attendance(jsonb)'::regprocedure);
begin
  def := replace(def,
    'ends := starts + make_interval(mins => coalesce((g ->> ''durationMins'')::int, 120));',
    'ends := starts + make_interval(mins => least(greatest(coalesce(nullif(g ->> ''durationMins'', '''')::int, 120), 15), 240));');
  def := replace(def,
    'if local_now < starts - interval ''60 minutes'' or local_now > ends + interval ''3 hours'' then',
    'if local_now < starts - interval ''15 minutes'' or local_now >= ends then');
  def := replace(def,
    'Attendance is open from an hour before until three hours after the gathering.',
    'Attendance is open from 15 minutes before the gathering until it ends.');
  if position('interval ''3 hours''' in def) > 0 then
    raise exception 'record_attendance did not match the expected text; not changed.';
  end if;
  execute def;
end;
$$;
