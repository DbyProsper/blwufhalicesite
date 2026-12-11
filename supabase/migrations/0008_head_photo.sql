-- A department head without a profile photo shows the photo from "Leaders on the website":
-- the leader whose name has the head's first name, preferring one listed under that department.

create or replace function public.dept_heads()
returns table(dept text, dept_name text, first_name text, surname text, photo text, whatsapp text, group_link text)
language sql stable security definer set search_path = '' as $$
  select d.key, d.name, m.first_name, m.surname,
    coalesce(nullif(m.photo, ''), (
      select l #>> '{photo,src}'
      from jsonb_array_elements(coalesce(private.published() -> 'leaders', '[]'::jsonb)) l
      where coalesce((l ->> 'hidden')::boolean, false) = false
        and coalesce(l #>> '{photo,src}', '') <> ''
        and m.first_name <> ''
        and l ->> 'name' ~* ('\m' || regexp_replace(m.first_name, '([^[:alnum:] ])', '\\\1', 'g') || '\M')
      order by (coalesce(l ->> 'department', '') <> ''
                and (position(lower(l ->> 'department') in lower(d.name)) > 0
                     or position(d.key in lower(l ->> 'department')) > 0)) desc
      limit 1
    ), ''),
    case when auth.uid() is not null then coalesce(nullif(m.whatsapp, ''), m.phone) else '' end,
    case when private.my_dept() = d.key or private.my_led_dept() = d.key or private.is_admin() then d.whatsapp_link else '' end
  from public.departments d join public.members m on m.id = d.leader_member_id;
$$;
