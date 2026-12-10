-- The prayer team leader sees and handles prayer requests, except those marked "pastor only".
drop policy if exists "Prayer leader reads prayer requests" on public.submissions;
drop policy if exists "Prayer leader updates prayer requests" on public.submissions;
create policy "Prayer leader reads prayer requests" on public.submissions for select to authenticated
  using (kind = 'prayer' and coalesce((data->>'private')::boolean, false) = false and (select private.my_led_dept()) = 'prayer');
create policy "Prayer leader updates prayer requests" on public.submissions for update to authenticated
  using (kind = 'prayer' and coalesce((data->>'private')::boolean, false) = false and (select private.my_led_dept()) = 'prayer')
  with check (kind = 'prayer' and coalesce((data->>'private')::boolean, false) = false and (select private.my_led_dept()) = 'prayer');
