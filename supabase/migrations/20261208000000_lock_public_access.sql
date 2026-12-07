-- Lock the database to the public (anon) key.
--
-- Until now every app table had a policy "ems_app_access ... using (true)":
-- anyone holding the public key (it ships in the browser) could read and
-- change any event, registration, coupon or club. The app signs in with
-- next-auth, so Postgres can't tell users apart; private reads and all writes
-- now go through the server (/api/data and the other API routes), which
-- checks role and club ownership and uses the service role key.
--
-- After this migration the public key can only READ:
--   events        approved and live (publish_at empty or passed)
--   clubs         not removed by the admin
--   event_tickets ticket list of live events
--   event_forms   registration questions of live events
-- and nothing else. The users table (emails, phones) is closed to it.
--
-- Nothing is deleted: only grants and policies change. The service role
-- (server) is not affected by RLS.

begin;

-- 1. Remove the allow-everything policies and all public writes.
do $$
declare
  t text;
begin
  foreach t in array array[
    'clubs', 'events', 'club_event_calendar', 'event_tickets', 'event_coupons',
    'event_forms', 'event_participants', 'student_council', 'faculty_council',
    'after_event_reports'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists ems_app_access on public.%I', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- 2. Public, read-only views of live data.
grant select on public.events to anon, authenticated;
grant select on public.clubs to anon, authenticated;
grant select on public.event_tickets to anon, authenticated;
grant select on public.event_forms to anon, authenticated;

drop policy if exists ems_public_read_events on public.events;
create policy ems_public_read_events on public.events
  for select to anon, authenticated
  using (status = 'approved' and (publish_at is null or publish_at <= now()));

drop policy if exists ems_public_read_clubs on public.clubs;
create policy ems_public_read_clubs on public.clubs
  for select to anon, authenticated
  using (coalesce(is_active, true));

drop policy if exists ems_public_read_tickets on public.event_tickets;
create policy ems_public_read_tickets on public.event_tickets
  for select to anon, authenticated
  using (exists (
    select 1 from public.events e
    where e.id = event_tickets.event_id
      and e.status = 'approved'
      and (e.publish_at is null or e.publish_at <= now())
  ));

drop policy if exists ems_public_read_forms on public.event_forms;
create policy ems_public_read_forms on public.event_forms
  for select to anon, authenticated
  using (exists (
    select 1 from public.events e
    where e.id = event_forms.event_id
      and e.status = 'approved'
      and (e.publish_at is null or e.publish_at <= now())
  ));

-- 3. Users: no public reads at all (the app reads roles through /api/me).
drop policy if exists ems_users_read on public.users;
revoke all on public.users from anon, authenticated;

-- 4. Storage: uploads only through the server (/api/storage/upload).
--    Files stay public to read (banners, report images).
drop policy if exists ems_report_uploads on storage.objects;

commit;
