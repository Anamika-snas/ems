-- Club membership: students who joined a club from its public page.
--
-- One row per student per club. Only the server (service role) reads and
-- writes it: students join/leave through /api/clubs/<id>/membership, clubs
-- see their list through /api/club/members, and public pages get counts
-- only, never the list.
--
-- Additive: one new table. Safe to re-run.
-- Undo: drop table public.club_members;

begin;

create table if not exists public.club_members (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  email text not null,
  name text,
  role text not null default 'member'
    check (role in ('member', 'core')),
  status text not null default 'active'
    check (status in ('active', 'removed')),
  joined_at timestamptz not null default now()
);

create unique index if not exists club_members_club_user_key
  on public.club_members (club_id, user_id);
create index if not exists club_members_club_idx
  on public.club_members (club_id, status);
create index if not exists club_members_user_idx
  on public.club_members (user_id);

-- Private: server only.
alter table public.club_members enable row level security;
revoke all on public.club_members from anon, authenticated;

commit;
