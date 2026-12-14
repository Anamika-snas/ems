-- Admin governance, part 2: budgets, venues & resources, announcement
-- targeting, certificate revocation, semester reviews, locked audit log.
--
-- Run AFTER 20261217000000_admin_governance.sql.
-- Additive only. All new tables are server-only (RLS on, no grants);
-- the app reaches them through API routes that check the caller's role.
--
-- Undo (drops only what this file adds):
--   drop table public.budget_expenses, public.budget_requests,
--     public.club_budgets, public.resource_bookings, public.resources,
--     public.announcement_reads, public.semester_reviews;
--   alter table public.announcements drop column kind, drop column targets,
--     drop column publish_at, drop column expires_at;
--   alter table public.event_certificates drop column revoked_at,
--     drop column revoke_reason, drop column revoked_by;
--   drop function public.budget_decide(uuid, text, numeric, text, uuid, text);
--   drop trigger audit_logs_lock on public.audit_logs;
--   drop function public.audit_logs_locked();

begin;

create extension if not exists btree_gist;

-- ── Budgets ─────────────────────────────────────────────────────────────
-- One allocation per club per semester ("2026-27 Odd" style label).
create table if not exists public.club_budgets (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  semester text not null check (length(trim(semester)) between 3 and 40),
  allocated numeric(12, 2) not null check (allocated >= 0),
  note text,
  set_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (club_id, semester)
);
alter table public.club_budgets enable row level security;
revoke all on public.club_budgets from anon, authenticated;

create table if not exists public.budget_requests (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  event_id uuid references public.events (id) on delete set null,
  semester text not null,
  category text not null check (category in
    ('venue', 'equipment', 'printing', 'food', 'prizes', 'travel',
     'guest', 'marketing', 'other')),
  description text not null check (length(description) between 3 and 2000),
  -- [{ item, amount }]: the club's estimate, line by line
  estimate jsonb not null default '[]'::jsonb
    check (jsonb_typeof(estimate) = 'array' and jsonb_array_length(estimate) <= 30),
  -- [{ url, name }]: quotes and supporting papers
  documents jsonb not null default '[]'::jsonb
    check (jsonb_typeof(documents) = 'array' and jsonb_array_length(documents) <= 10),
  amount_requested numeric(12, 2) not null check (amount_requested > 0),
  amount_approved numeric(12, 2) check (amount_approved >= 0),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'partial', 'rejected', 'withdrawn')),
  remarks text,
  -- [{ at, by, by_name, action, amount, remarks }]: append-only by the API
  history jsonb not null default '[]'::jsonb,
  reviewed_by uuid references public.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (amount_approved is null or amount_approved <= amount_requested)
);
create index if not exists budget_requests_club_idx
  on public.budget_requests (club_id, semester);
create index if not exists budget_requests_status_idx
  on public.budget_requests (status, created_at desc);
alter table public.budget_requests enable row level security;
revoke all on public.budget_requests from anon, authenticated;

-- What was actually spent against an approved request (bills).
create table if not exists public.budget_expenses (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.budget_requests (id) on delete cascade,
  club_id uuid not null references public.clubs (id) on delete cascade,
  description text not null check (length(description) between 2 and 300),
  amount numeric(12, 2) not null check (amount > 0),
  bill_url text,
  spent_on date,
  status text not null default 'submitted'
    check (status in ('submitted', 'verified', 'rejected')),
  remarks text,
  created_at timestamptz not null default now()
);
create index if not exists budget_expenses_request_idx
  on public.budget_expenses (request_id);
alter table public.budget_expenses enable row level security;
revoke all on public.budget_expenses from anon, authenticated;

-- Decide a budget request in one transaction. Locks the club's allocation
-- for that semester so two approvals at once can't spend past it.
-- Returns the updated request row. Errors carry a readable message.
create or replace function public.budget_decide(
  p_request uuid,
  p_status text,          -- approved | partial | rejected
  p_amount numeric,       -- approved amount (ignored for rejected)
  p_remarks text,
  p_actor uuid,
  p_actor_name text
)
returns public.budget_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.budget_requests;
  alloc numeric;
  used numeric;
  amt numeric;
begin
  if p_status not in ('approved', 'partial', 'rejected') then
    raise exception 'Unknown decision';
  end if;
  select * into r from public.budget_requests where id = p_request for update;
  if not found then raise exception 'Request not found'; end if;
  if r.status not in ('pending') then
    raise exception 'This request was already decided';
  end if;

  amt := case
    when p_status = 'rejected' then null
    when p_status = 'approved' then r.amount_requested
    else p_amount end;
  if p_status = 'partial' and (amt is null or amt <= 0 or amt >= r.amount_requested) then
    raise exception 'A partial amount must be more than 0 and less than requested';
  end if;

  if amt is not null then
    select allocated into alloc from public.club_budgets
      where club_id = r.club_id and semester = r.semester for update;
    if found then
      select coalesce(sum(amount_approved), 0) into used
        from public.budget_requests
       where club_id = r.club_id and semester = r.semester
         and status in ('approved', 'partial') and id <> r.id;
      if used + amt > alloc then
        raise exception 'Only % left in this club''s allocation', alloc - used;
      end if;
    end if;
  end if;

  update public.budget_requests
     set status = p_status,
         amount_approved = amt,
         remarks = p_remarks,
         reviewed_by = p_actor,
         reviewed_at = now(),
         updated_at = now(),
         history = history || jsonb_build_array(jsonb_build_object(
           'at', now(), 'by', p_actor, 'by_name', p_actor_name,
           'action', p_status, 'amount', amt, 'remarks', p_remarks))
   where id = r.id
  returning * into r;
  return r;
end $$;
revoke all on function public.budget_decide(uuid, text, numeric, text, uuid, text)
  from public, anon, authenticated;

-- ── Venues & resources ──────────────────────────────────────────────────
create table if not exists public.resources (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 120),
  kind text not null check (kind in
    ('auditorium', 'seminar_hall', 'classroom', 'lab', 'sports',
     'projector', 'camera', 'sound', 'photography', 'other')),
  location text,
  capacity integer check (capacity is null or capacity > 0),
  quantity integer not null default 1 check (quantity > 0),
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index if not exists resources_name_key
  on public.resources (lower(name));
alter table public.resources enable row level security;
revoke all on public.resources from anon, authenticated;

create table if not exists public.resource_bookings (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references public.resources (id) on delete cascade,
  club_id uuid references public.clubs (id) on delete cascade,
  event_id uuid references public.events (id) on delete set null,
  purpose text not null check (length(purpose) between 3 and 500),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  remarks text,
  requested_by uuid references public.users (id) on delete set null,
  decided_by uuid references public.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index if not exists resource_bookings_time_idx
  on public.resource_bookings (resource_id, starts_at);
create index if not exists resource_bookings_club_idx
  on public.resource_bookings (club_id, created_at desc);
-- The database itself refuses two APPROVED bookings of one resource that
-- overlap in time, even if two admins approve at the same moment.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'resource_bookings_no_overlap') then
    alter table public.resource_bookings add constraint resource_bookings_no_overlap
      exclude using gist (
        resource_id with =,
        tstzrange(starts_at, ends_at, '[)') with &&
      ) where (status = 'approved');
  end if;
end $$;
alter table public.resource_bookings enable row level security;
revoke all on public.resource_bookings from anon, authenticated;

-- ── Announcements: kind, targets, schedule, expiry, read receipts ──────
alter table public.announcements
  add column if not exists kind text not null default 'general',
  -- { clubs: [uuid], departments: [text], roles: ['faculty','club'] }
  add column if not exists targets jsonb not null default '{}'::jsonb,
  add column if not exists publish_at timestamptz,
  add column if not exists expires_at timestamptz;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'announcements_kind_check') then
    alter table public.announcements add constraint announcements_kind_check
      check (kind in ('general', 'urgent', 'deadline', 'recruitment',
                      'policy', 'reminder'));
  end if;
end $$;
-- Wider audience list (keeps the old values).
alter table public.announcements drop constraint if exists announcements_audience_check;
alter table public.announcements add constraint announcements_audience_check
  check (audience in ('all', 'students', 'clubs', 'faculty',
                      'selected_clubs', 'departments'));

create table if not exists public.announcement_reads (
  announcement_id uuid not null references public.announcements (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (announcement_id, user_id)
);
alter table public.announcement_reads enable row level security;
revoke all on public.announcement_reads from anon, authenticated;

-- ── Certificate revocation ──────────────────────────────────────────────
alter table public.event_certificates
  add column if not exists revoked_at timestamptz,
  add column if not exists revoke_reason text,
  add column if not exists revoked_by uuid references public.users (id) on delete set null;

-- ── Semester reviews ────────────────────────────────────────────────────
create table if not exists public.semester_reviews (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  semester text not null check (length(trim(semester)) between 3 and 40),
  -- Numbers EMS already knows, frozen when the club submits.
  snapshot jsonb not null default '{}'::jsonb,
  achievements text not null default '',
  recruitment text not null default '',
  major_activities text not null default '',
  challenges text not null default '',
  next_plans text not null default '',
  budget_notes text not null default '',
  photos jsonb not null default '[]'::jsonb
    check (jsonb_typeof(photos) = 'array' and jsonb_array_length(photos) <= 12),
  status text not null default 'draft'
    check (status in ('draft', 'submitted', 'changes_requested', 'approved')),
  remarks text,
  history jsonb not null default '[]'::jsonb,
  submitted_at timestamptz,
  reviewed_by uuid references public.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (club_id, semester)
);
alter table public.semester_reviews enable row level security;
revoke all on public.semester_reviews from anon, authenticated;

-- ── Audit log is append-only ────────────────────────────────────────────
-- Nobody (not even the service role used by the app) can change or remove
-- a row. Only a database owner who drops this trigger could.
create or replace function public.audit_logs_locked()
returns trigger language plpgsql as $$
begin
  raise exception 'audit_logs is append-only';
end $$;
drop trigger if exists audit_logs_lock on public.audit_logs;
create trigger audit_logs_lock
  before update or delete on public.audit_logs
  for each row execute function public.audit_logs_locked();
create index if not exists audit_logs_entity_idx
  on public.audit_logs (entity, entity_id, created_at desc);

commit;
