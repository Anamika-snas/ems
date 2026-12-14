-- Admin governance, part 1: club status, coordinators, club requests,
-- event cancellation.
--
-- clubs.status            active | inactive | pending_approval |
--                         under_review | suspended | archived
--                         (is_active stays in step: true only for active,
--                         so every public page keeps working unchanged)
-- clubs.status_reason     why it was suspended / archived / etc.
-- clubs.faculty_coordinator_id
--                         the faculty account that supervises the club
--                         (the text columns faculty_coordinator* stay as
--                         the printed name / designation)
-- club_members.role       + 'lead' and 'president'
-- club_requests           a student or faculty member asks for a new club;
--                         the admin approves (and creates the club login) or
--                         rejects with a reason
-- events: 'cancelled' status, cancelled_at, cancel_reason
--
-- Additive only. Server-only tables. Safe to re-run.
-- Undo:
--   drop table public.club_requests;
--   alter table public.clubs drop column status, drop column status_reason,
--     drop column status_changed_at, drop column faculty_coordinator_id;
--   alter table public.events drop column cancelled_at,
--     drop column cancel_reason, drop column changes_requested_at;
--   (an enum value can't be dropped; 'cancelled' stays unused)

-- Enum values can't be added and used in one transaction: do it first.
alter type public.event_status_enum add value if not exists 'cancelled';

begin;

-- ── Clubs ───────────────────────────────────────────────────────────────
alter table public.clubs
  add column if not exists status text,
  add column if not exists status_reason text,
  add column if not exists status_changed_at timestamptz,
  add column if not exists faculty_coordinator_id uuid
    references public.users (id) on delete set null;

update public.clubs
   set status = case when is_active is false then 'inactive' else 'active' end
 where status is null;
alter table public.clubs alter column status set default 'active';
alter table public.clubs alter column status set not null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'clubs_status_check') then
    alter table public.clubs add constraint clubs_status_check
      check (status in ('active', 'inactive', 'pending_approval',
                        'under_review', 'suspended', 'archived'));
  end if;
end $$;
create index if not exists clubs_status_idx on public.clubs (status);
create index if not exists clubs_faculty_idx on public.clubs (faculty_coordinator_id);

-- ── Club member roles ───────────────────────────────────────────────────
alter table public.club_members drop constraint if exists club_members_role_check;
alter table public.club_members add constraint club_members_role_check
  check (role in ('member', 'core', 'lead', 'president'));

-- ── Club requests ───────────────────────────────────────────────────────
create table if not exists public.club_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 120),
  category text not null default '',
  description text not null default '' check (length(description) <= 4000),
  objectives text not null default '' check (length(objectives) <= 2000),
  proposed_faculty text not null default '',
  contact_email text not null,
  requested_by uuid references public.users (id) on delete set null,
  requested_by_name text,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'withdrawn')),
  review_note text,
  reviewed_by uuid references public.users (id) on delete set null,
  reviewed_at timestamptz,
  club_id uuid references public.clubs (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists club_requests_status_idx
  on public.club_requests (status, created_at desc);
alter table public.club_requests enable row level security;
revoke all on public.club_requests from anon, authenticated;

-- ── Event cancellation ──────────────────────────────────────────────────
alter table public.events
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancel_reason text,
  -- set when the admin sent the event back asking for changes (status is
  -- then 'rejected' so the club can edit); null for a plain rejection
  add column if not exists changes_requested_at timestamptz;

commit;
