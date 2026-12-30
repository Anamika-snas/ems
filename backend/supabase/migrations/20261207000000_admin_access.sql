-- Admin (super admin) controls: block accounts and soft-remove clubs.
--
-- users.is_active = false  → the account cannot sign in, and an open session
--                            ends within a minute (see the jwt callback in
--                            app/api/auth/[...nextauth]/route.ts).
-- clubs.is_active = false  → the club is hidden from the public site. Its rows,
--                            events and registrations stay, so it can be
--                            restored from the admin console.
--
-- Additive only: no rows are changed or removed.

alter table public.users
  add column if not exists is_active boolean not null default true;

alter table public.clubs
  add column if not exists is_active boolean not null default true;

-- Public pages list clubs where is_active is true.
create index if not exists clubs_is_active_idx on public.clubs (is_active);
