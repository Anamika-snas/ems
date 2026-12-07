-- Departments, full event details and the event lifecycle.
--
-- Lifecycle (stage is worked out in lib/events/lifecycle.ts):
--   Draft -> Submitted -> Under review -> Approved -> Published
--   -> Registration open -> Registration closed -> Ongoing -> Completed
--   -> Results published -> Archived
-- Only draft / pending_approval (submitted) / under_review / approved /
-- rejected are stored in events.status; the rest follow from dates,
-- publish_at, results_status and archived_at.
--
-- Additive only: new table, new nullable columns, new enum value.

-- 0. events.status is the enum event_status_enum. Make sure it has every
--    stage the app stores ("if not exists" skips values already there).
alter type public.event_status_enum add value if not exists 'draft';
alter type public.event_status_enum add value if not exists 'pending_approval';
alter type public.event_status_enum add value if not exists 'under_review';
alter type public.event_status_enum add value if not exists 'approved';
alter type public.event_status_enum add value if not exists 'rejected';

begin;

-- 1. Departments ----------------------------------------------------------
create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  name text not null,
  -- JNTUH branch codes of students in this department (05 = CSE …).
  branch_codes text[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists departments_code_key
  on public.departments (lower(code));

insert into public.departments (code, name, branch_codes) values
  ('CSE', 'Computer Science and Engineering', '{05}'),
  ('CSE (AI&ML)', 'CSE (Artificial Intelligence and Machine Learning)', '{66}'),
  ('CSE (DS)', 'CSE (Data Science)', '{67}'),
  ('CSE (CS)', 'CSE (Cyber Security)', '{62}'),
  ('CSE (IoT)', 'CSE (Internet of Things)', '{69}'),
  ('IT', 'Information Technology', '{12}'),
  ('ECE', 'Electronics and Communication Engineering', '{04}'),
  ('EEE', 'Electrical and Electronics Engineering', '{02}'),
  ('MECH', 'Mechanical Engineering', '{03}'),
  ('CIVIL', 'Civil Engineering', '{01}'),
  ('AERO', 'Aeronautical Engineering', '{21}'),
  ('H&S', 'Humanities and Sciences', '{}'),
  ('MBA', 'Master of Business Administration', '{}')
on conflict do nothing;

alter table public.departments enable row level security;
revoke all on public.departments from anon, authenticated;
grant select on public.departments to anon, authenticated;
drop policy if exists ems_public_read_departments on public.departments;
create policy ems_public_read_departments on public.departments
  for select to anon, authenticated using (is_active);

-- 2. Event details --------------------------------------------------------
alter table public.events
  add column if not exists category text,
  add column if not exists organising_department_id uuid,
  add column if not exists target_department_ids uuid[] not null default '{}',
  add column if not exists eligible_years smallint[] not null default '{}',
  add column if not exists eligible_branches text[] not null default '{}',
  add column if not exists registration_opens_at timestamptz,
  add column if not exists registration_closes_at timestamptz,
  add column if not exists meeting_link text,
  add column if not exists participation text not null default 'individual',
  add column if not exists team_min smallint,
  add column if not exists team_max smallint,
  add column if not exists max_participants integer,
  add column if not exists registration_fee numeric not null default 0,
  add column if not exists rules text,
  add column if not exists prizes text,
  add column if not exists contact_name text,
  add column if not exists contact_email text,
  add column if not exists contact_phone text,
  -- Review
  add column if not exists submitted_at timestamptz,
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid,
  add column if not exists review_feedback text,
  -- Results and archive
  add column if not exists results_status text not null default 'none',
  add column if not exists results_published_at timestamptz,
  add column if not exists archived_at timestamptz;

alter table public.events
  drop constraint if exists events_org_department_fkey;
alter table public.events
  add constraint events_org_department_fkey
  foreign key (organising_department_id)
  references public.departments (id) on delete set null not valid;

-- status: the enum above already limits the values (no check needed).

alter table public.events drop constraint if exists events_category_check;
alter table public.events add constraint events_category_check
  check (category is null or category in (
    'hackathon', 'workshop', 'technical_competition', 'seminar',
    'tech_talk', 'bootcamp', 'cultural', 'sports', 'other')) not valid;

alter table public.events drop constraint if exists events_participation_check;
alter table public.events add constraint events_participation_check
  check (participation in ('individual', 'team')) not valid;

alter table public.events drop constraint if exists events_team_size_check;
alter table public.events add constraint events_team_size_check
  check (team_min is null or team_max is null
         or (team_min >= 1 and team_max >= team_min)) not valid;

alter table public.events drop constraint if exists events_results_status_check;
alter table public.events add constraint events_results_status_check
  check (results_status in ('none', 'submitted', 'published')) not valid;

alter table public.events drop constraint if exists events_reg_window_check;
alter table public.events add constraint events_reg_window_check
  check (registration_opens_at is null or registration_closes_at is null
         or registration_closes_at >= registration_opens_at) not valid;

create index if not exists events_category_idx on public.events (category);
create index if not exists events_org_department_idx
  on public.events (organising_department_id);
create index if not exists events_archived_idx on public.events (archived_at);

commit;
