-- Event results and attendance, entered by the club after its event.
--
-- event_winners     one row per winner (a team is several rows sharing a
--                   position and team_name). Public pages show name, prize
--                   and team; roll numbers stay with the club and the admin.
-- event_attendance  who actually came. Can be filled from registrations or
--                   typed / pasted in for walk-ins.
--
-- Both tables are written only by server routes (service role) that check
-- the caller owns the event or is the admin, so anon/authenticated get no
-- access at all.
--
-- Additive only: two new tables, nothing existing is changed.

create table if not exists public.event_winners (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  position integer not null check (position between 1 and 50),
  prize text,
  name text not null check (length(trim(name)) > 0),
  roll_no text,
  team_name text,
  created_at timestamptz not null default now()
);
create index if not exists event_winners_event_id_idx
  on public.event_winners (event_id, position);

create table if not exists public.event_attendance (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  participant_id uuid references public.event_participants (id) on delete set null,
  name text not null check (length(trim(name)) > 0),
  roll_no text,
  email text,
  created_at timestamptz not null default now()
);
create index if not exists event_attendance_event_id_idx
  on public.event_attendance (event_id);
-- One entry per roll number per event (case-insensitive).
create unique index if not exists event_attendance_event_roll_uidx
  on public.event_attendance (event_id, lower(roll_no))
  where roll_no is not null;

alter table public.event_winners enable row level security;
alter table public.event_attendance enable row level security;
revoke all on public.event_winners from anon, authenticated;
revoke all on public.event_attendance from anon, authenticated;
