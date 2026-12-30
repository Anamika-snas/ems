-- Club activity feed, event schedules and QR check-in.
--
-- club_activities         posts a club writes for its public page (title,
--                         text, photos, category, optional event, pin,
--                         scheduled publish time). Photos are a jsonb list
--                         of { url, caption }: they are always read with the
--                         post, so a separate media table buys nothing.
-- event_sessions          the sessions of one event (multi-day schedule).
-- events.schedule_published_at
--                         null = schedule is a draft only the club sees.
-- event_attendance        gains how and by whom each check-in was made.
-- event_attendance_log    append-only audit trail of check-ins, duplicate
--                         scans, manual changes and removals.
--
-- All tables are read and written only by server routes (service role)
-- that check the caller owns the club / event or is the admin, so anon and
-- authenticated get no access at all.
--
-- Additive only. Safe to re-run.
-- Undo:
--   drop table public.event_attendance_log;
--   drop table public.event_sessions;
--   drop table public.club_activities;
--   alter table public.events drop column schedule_published_at;
--   alter table public.event_attendance drop column method,
--     drop column checked_in_by;

begin;

-- ── Activity feed ───────────────────────────────────────────────────────
create table if not exists public.club_activities (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  event_id uuid references public.events (id) on delete set null,
  category text not null default 'update'
    check (category in ('announcement', 'workshop', 'event', 'results',
                        'achievement', 'recruitment', 'photos', 'update')),
  title text not null check (length(trim(title)) between 1 and 160),
  body text not null default '' check (length(body) <= 4000),
  media jsonb not null default '[]'::jsonb
    check (jsonb_typeof(media) = 'array' and jsonb_array_length(media) <= 12),
  pinned boolean not null default false,
  publish_at timestamptz not null default now(),
  posted_by uuid references public.users (id) on delete set null,
  posted_by_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists club_activities_feed_idx
  on public.club_activities (club_id, publish_at desc);
create index if not exists club_activities_event_idx
  on public.club_activities (event_id);

-- ── Event schedule ──────────────────────────────────────────────────────
create table if not exists public.event_sessions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 160),
  description text not null default '' check (length(description) <= 2000),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  venue text not null default '' check (length(venue) <= 120),
  speaker text not null default '' check (length(speaker) <= 160),
  category text not null default 'session'
    check (category in ('session', 'talk', 'workshop', 'hands_on',
                        'competition', 'break', 'ceremony', 'other')),
  banner_url text not null default '',
  instructions text not null default '' check (length(instructions) <= 1000),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint event_sessions_time_order check (ends_at > starts_at)
);
create index if not exists event_sessions_event_idx
  on public.event_sessions (event_id, starts_at, position);

alter table public.events
  add column if not exists schedule_published_at timestamptz;

-- ── Check-in ────────────────────────────────────────────────────────────
alter table public.event_attendance
  add column if not exists method text not null default 'manual',
  add column if not exists checked_in_by uuid
    references public.users (id) on delete set null;
do $$
begin
  if not exists (select 1 from pg_constraint
                 where conname = 'event_attendance_method_check') then
    alter table public.event_attendance
      add constraint event_attendance_method_check
      check (method in ('manual', 'qr', 'import'));
  end if;
end $$;
-- One check-in per registration (QR scans race each other).
do $$
begin
  create unique index if not exists event_attendance_event_participant_uidx
    on public.event_attendance (event_id, participant_id)
    where participant_id is not null;
exception when unique_violation then
  -- Old duplicate rows: the app still checks before inserting.
  raise notice 'event_attendance has duplicate registrations; unique index skipped.';
end $$;

create table if not exists public.event_attendance_log (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  participant_id uuid references public.event_participants (id) on delete set null,
  attendance_id uuid,
  action text not null
    check (action in ('check_in', 'duplicate_scan', 'rejected_scan',
                      'manual_add', 'remove', 'import')),
  method text,
  name text,
  detail text,
  actor_id uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists event_attendance_log_event_idx
  on public.event_attendance_log (event_id, created_at desc);

-- ── Server only ─────────────────────────────────────────────────────────
alter table public.club_activities enable row level security;
alter table public.event_sessions enable row level security;
alter table public.event_attendance_log enable row level security;
revoke all on public.club_activities from anon, authenticated;
revoke all on public.event_sessions from anon, authenticated;
revoke all on public.event_attendance_log from anon, authenticated;

commit;
