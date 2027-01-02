-- Indexes for lookups by person, club, event or team, and last-line limits on
-- event values (the forms and the API check them first).
-- Safe to run again. NOT VALID: rows saved before today are not checked until
-- they are changed, so the script can't fail on old data.

create index if not exists announcement_reads_user_idx on public.announcement_reads (user_id);
create index if not exists announcements_event_idx on public.announcements (event_id);
create index if not exists budget_expenses_club_idx on public.budget_expenses (club_id);
create index if not exists budget_requests_event_idx on public.budget_requests (event_id);
create index if not exists club_requests_club_idx on public.club_requests (club_id);
create index if not exists event_certificates_club_idx on public.event_certificates (club_id);
create index if not exists event_feedback_user_idx on public.event_feedback (user_id);
create index if not exists event_participants_team_idx on public.event_participants (team_id);
create index if not exists notifications_club_idx on public.notifications (club_id);
create index if not exists notifications_event_idx on public.notifications (event_id);
create index if not exists resource_bookings_event_idx on public.resource_bookings (event_id);
create index if not exists team_invites_event_idx on public.team_invites (event_id);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'events_end_after_start' and conrelid = 'public.events'::regclass) then
    alter table public.events add constraint events_end_after_start
      check (end_datetime >= start_datetime) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'events_capacity_positive' and conrelid = 'public.events'::regclass) then
    alter table public.events add constraint events_capacity_positive
      check (max_participants > 0) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'events_fee_not_negative' and conrelid = 'public.events'::regclass) then
    alter table public.events add constraint events_fee_not_negative
      check (registration_fee >= 0) not valid;
  end if;
end $$;
