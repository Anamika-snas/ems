-- Student portal: notifications, following clubs, membership applications,
-- team invitations, event feedback, event suggestions and volunteers.
--
-- users.interests             what a student likes (drives suggestions)
-- events.allow_cancellation   may students cancel their own registration
-- events.cancellation_closes_at   last moment to cancel (null = event start)
-- events.anonymous_feedback   may feedback be sent without a name
-- events.approved_details     venue and times students were last told about,
--                             kept while an approved event is sent back
-- clubs.join_mode             open (join at once, as before) | apply | closed
-- notifications               one row per student per thing that happened
-- club_follows, club_applications, team_invites, event_feedback,
-- event_suggestions, event_volunteers
--
-- Every new table is read and written only by server routes (service role)
-- that check who is calling, so anon and authenticated get no access.
--
-- Additive only: nothing is dropped or rewritten. Safe to re-run.
-- Needs the migrations up to 20261217010000_admin_operations.sql.
-- Undo:
--   drop table public.event_volunteers, public.event_suggestions,
--     public.event_feedback, public.team_invites, public.club_applications,
--     public.club_follows, public.notifications;
--   alter table public.clubs drop column join_mode,
--     drop column recruitment_note, drop column recruitment_closes_at;
--   alter table public.events drop column allow_cancellation,
--     drop column cancellation_closes_at, drop column anonymous_feedback,
--     drop column approved_details;
--   alter table public.users drop column interests;

begin;

-- ── New columns ─────────────────────────────────────────────────────────
alter table public.users
  add column if not exists interests text[] not null default '{}';

alter table public.events
  add column if not exists allow_cancellation boolean not null default true,
  add column if not exists cancellation_closes_at timestamptz,
  add column if not exists anonymous_feedback boolean not null default true,
  add column if not exists approved_details jsonb;

alter table public.clubs
  add column if not exists join_mode text not null default 'open',
  add column if not exists recruitment_note text,
  add column if not exists recruitment_closes_at timestamptz;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'clubs_join_mode_check') then
    alter table public.clubs add constraint clubs_join_mode_check
      check (join_mode in ('open', 'apply', 'closed'));
  end if;
end $$;

-- ── Notifications ───────────────────────────────────────────────────────
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  kind text not null check (length(kind) between 1 and 40),
  title text not null check (length(title) between 1 and 200),
  body text not null default '' check (length(body) <= 1000),
  href text,
  event_id uuid references public.events (id) on delete cascade,
  club_id uuid references public.clubs (id) on delete cascade,
  -- Same thing twice for one person is stored once.
  dedupe_key text not null,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint notifications_user_dedupe_key unique (user_id, dedupe_key)
);
create index if not exists notifications_user_idx
  on public.notifications (user_id, created_at desc);
create index if not exists notifications_unread_idx
  on public.notifications (user_id) where read_at is null;

-- ── Following and applying to clubs ─────────────────────────────────────
-- Own id rather than a (club, user) primary key: the API layer would read
-- that as a second clubs-users link and refuse existing nested queries.
create table if not exists public.club_follows (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint club_follows_once unique (club_id, user_id)
);
create index if not exists club_follows_user_idx
  on public.club_follows (user_id);

create table if not exists public.club_applications (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  email text not null,
  name text,
  roll_no text,
  message text not null check (length(message) between 1 and 2000),
  status text not null default 'submitted'
    check (status in ('submitted', 'under_review', 'accepted', 'rejected',
                      'withdrawn')),
  review_note text,
  reviewed_by uuid references public.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
-- One open application per student per club.
create unique index if not exists club_applications_open_key
  on public.club_applications (club_id, user_id)
  where status in ('submitted', 'under_review');
create index if not exists club_applications_club_idx
  on public.club_applications (club_id, status, created_at desc);
create index if not exists club_applications_user_idx
  on public.club_applications (user_id, created_at desc);

-- ── Team invitations ────────────────────────────────────────────────────
create table if not exists public.team_invites (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.event_teams (id) on delete cascade,
  event_id uuid not null references public.events (id) on delete cascade,
  invitee_id uuid not null references public.users (id) on delete cascade,
  invited_by uuid references public.users (id) on delete set null,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  responded_at timestamptz
);
create unique index if not exists team_invites_pending_key
  on public.team_invites (team_id, invitee_id) where status = 'pending';
create index if not exists team_invites_invitee_idx
  on public.team_invites (invitee_id, status);

-- ── Feedback ────────────────────────────────────────────────────────────
create table if not exists public.event_feedback (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  overall smallint not null check (overall between 1 and 5),
  organization smallint not null check (organization between 1 and 5),
  -- Not every event has a speaker or a venue.
  speaker smallint check (speaker between 1 and 5),
  venue smallint check (venue between 1 and 5),
  comments text not null default '' check (length(comments) <= 2000),
  anonymous boolean not null default false,
  created_at timestamptz not null default now(),
  constraint event_feedback_once unique (event_id, user_id)
);

-- ── Event suggestions ───────────────────────────────────────────────────
create table if not exists public.event_suggestions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  user_name text,
  user_email text not null,
  kind text not null
    check (kind in ('hackathon', 'workshop', 'guest_lecture', 'competition',
                    'cultural', 'other')),
  title text not null check (length(trim(title)) between 3 and 160),
  description text not null check (length(description) <= 4000),
  status text not null default 'submitted'
    check (status in ('submitted', 'under_review', 'accepted', 'rejected')),
  review_note text,
  reviewed_by uuid references public.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists event_suggestions_user_idx
  on public.event_suggestions (user_id, created_at desc);
create index if not exists event_suggestions_status_idx
  on public.event_suggestions (status, created_at desc);

-- ── Volunteers (named by the club running the event) ────────────────────
create table if not exists public.event_volunteers (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  roll_no text not null check (roll_no = upper(roll_no)),
  name text,
  duty text not null default '' check (length(duty) <= 120),
  added_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint event_volunteers_once unique (event_id, roll_no)
);
create index if not exists event_volunteers_roll_idx
  on public.event_volunteers (roll_no);

-- ── Server only ─────────────────────────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array[
    'notifications', 'club_follows', 'club_applications', 'team_invites',
    'event_feedback', 'event_suggestions', 'event_volunteers'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

commit;
