-- ============================================================================
-- EMS base schema
--
-- Every table, column, constraint, index, trigger, RLS policy and storage
-- bucket the app code uses. Built from the queries in app/, components/,
-- lib/ and scripts/ (see types/database.ts).
--
-- Safe to run on an empty project AND on the existing database:
--   * CREATE ... IF NOT EXISTS / ADD COLUMN IF NOT EXISTS everywhere
--   * constraints and policies are only added when missing
--   * nothing is dropped, truncated or deleted
--   * CHECK constraints are added NOT VALID, so old rows never block the run
--
-- Run order: this file, then supabase/seed.sql (optional demo data).
--
-- Auth model: the app signs users in with NextAuth, NOT Supabase Auth, so
-- auth.uid() is always NULL. Browser code talks to Supabase with the anon key,
-- so app tables allow anon access through RLS. `users` is the exception: anon
-- can read only the safe columns and cannot write; all user writes go through
-- server code that uses the service-role key.
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Shared trigger: keep updated_at fresh
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Adds a constraint only when it does not exist yet.
create or replace function public._ems_add_constraint(tbl regclass, cname text, ddl text)
returns void
language plpgsql
as $$
begin
  if not exists (select 1 from pg_constraint where conrelid = tbl and conname = cname) then
    begin
      execute format('alter table %s add constraint %I %s', tbl, cname, ddl);
    exception
      -- Column is a Postgres enum (e.g. users.role is user_role on the live
      -- DB). The enum already limits the values, so the CHECK is not needed.
      when invalid_text_representation or datatype_mismatch or undefined_function
        or unsafe_new_enum_value_usage then
        raise notice 'skipped constraint % on %: %', cname, tbl, sqlerrm;
    end;
  end if;
end;
$$;

-- Live DB stores users.role as enum user_role. Make sure every role the app
-- writes exists in it (code writes 'user', 'club', 'admin', 'faculty').
do $$
declare
  v text;
begin
  if exists (select 1 from pg_type where typname = 'user_role') then
    foreach v in array array['user', 'club', 'admin', 'faculty'] loop
      execute format('alter type user_role add value if not exists %L', v);
    end loop;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- users
-- ---------------------------------------------------------------------------
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.users
  add column if not exists full_name     text,
  add column if not exists first_name    text,
  add column if not exists last_name     text,
  add column if not exists phone_number  text,
  add column if not exists avatar_url    text,
  add column if not exists role          text not null default 'user',
  add column if not exists password_hash text;

-- Login, register and role lookups all fetch one row by email.
do $$
begin
  create unique index if not exists users_email_key on public.users (email);
exception when unique_violation then
  raise notice 'users.email has duplicates; unique index skipped. Clean them up and re-run.';
end $$;
select public._ems_add_constraint('public.users', 'users_role_check',
  $c$check (role in ('user', 'student', 'club', 'admin', 'faculty')) not valid$c$);

-- ---------------------------------------------------------------------------
-- clubs  (clubs.id = the owning user's id; owner_id points at users.id)
-- ---------------------------------------------------------------------------
create table if not exists public.clubs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.clubs
  add column if not exists name                            text,
  add column if not exists about                           text,
  add column if not exists description                     text,
  add column if not exists email                           text,
  add column if not exists avatar_url                      text,
  add column if not exists faculty_coordinator             text,
  add column if not exists faculty_coordinator_designation text,
  add column if not exists owner_id                        uuid,
  add column if not exists form_schema                     jsonb not null default '{}'::jsonb;

select public._ems_add_constraint('public.clubs', 'clubs_owner_id_fkey',
  'foreign key (owner_id) references public.users (id) on delete set null not valid');
create index if not exists clubs_owner_id_idx on public.clubs (owner_id);

-- ---------------------------------------------------------------------------
-- events
-- ---------------------------------------------------------------------------
-- Later migrations add values to this enum. The live DB has it (events.status
-- uses it); a new database needs it to exist.
do $$
begin
  if not exists (select 1 from pg_type where typname = 'event_status_enum'
                   and typnamespace = 'public'::regnamespace) then
    create type public.event_status_enum as enum
      ('draft', 'pending_approval', 'approved', 'rejected');
  end if;
end $$;

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.events
  add column if not exists name                   text not null default '',
  add column if not exists theme                  text,
  add column if not exists description            text,
  add column if not exists start_datetime         timestamptz,
  add column if not exists end_datetime           timestamptz,
  add column if not exists estimated_participants integer,
  add column if not exists estimated_budget       numeric,
  add column if not exists event_blueprint        text,
  add column if not exists event_type             text not null default 'free',
  add column if not exists status                 text not null default 'draft',
  add column if not exists hosted                 text not null default 'self',
  add column if not exists club_id                uuid,
  add column if not exists venue                  text,
  add column if not exists city                   text,
  add column if not exists country                text,
  add column if not exists additional_details     text,
  add column if not exists semester               text,
  add column if not exists quarter                text,
  add column if not exists date_range             text,
  add column if not exists banners                jsonb,
  add column if not exists theme_colors           jsonb;

select public._ems_add_constraint('public.events', 'events_club_id_fkey',
  'foreign key (club_id) references public.clubs (id) on delete cascade not valid');
select public._ems_add_constraint('public.events', 'events_status_check',
  $c$check (status in ('draft', 'pending_approval', 'approved', 'rejected')) not valid$c$);
select public._ems_add_constraint('public.events', 'events_hosted_check',
  $c$check (hosted in ('self', 'iic')) not valid$c$);
create index if not exists events_club_id_idx        on public.events (club_id);
create index if not exists events_status_idx         on public.events (status);
create index if not exists events_start_datetime_idx on public.events (start_datetime);

-- ---------------------------------------------------------------------------
-- club_event_calendar
-- ---------------------------------------------------------------------------
create table if not exists public.club_event_calendar (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  club_id  uuid not null references public.clubs (id)  on delete cascade,
  added_at timestamptz default now(),
  report_status text default 'Not Submitted',
  reviewer_comment text,
  review_request text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_club_event_calendar_event_id on public.club_event_calendar (event_id);
create index if not exists idx_club_event_calendar_club_id  on public.club_event_calendar (club_id);
create index if not exists idx_club_event_calendar_added_at on public.club_event_calendar (added_at desc);
create unique index if not exists idx_club_event_calendar_unique
  on public.club_event_calendar (event_id, club_id);

-- ---------------------------------------------------------------------------
-- event_tickets
-- ---------------------------------------------------------------------------
create table if not exists public.event_tickets (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  name text not null,
  ticket_class text not null default 'general',
  price numeric not null default 0,
  inclusions text[] default '{}',
  available_quantity integer not null default 0,
  sold_quantity integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select public._ems_add_constraint('public.event_tickets', 'event_tickets_class_check',
  $c$check (ticket_class in ('general', 'vip', 'premium')) not valid$c$);
create index if not exists event_tickets_event_id_idx on public.event_tickets (event_id);

-- ---------------------------------------------------------------------------
-- event_coupons
-- ---------------------------------------------------------------------------
create table if not exists public.event_coupons (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  code text not null,
  discount_amount numeric not null default 0,
  discount_type text not null default 'percentage',
  max_uses integer not null default 0,
  current_uses integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select public._ems_add_constraint('public.event_coupons', 'event_coupons_type_check',
  $c$check (discount_type in ('percentage', 'fixed')) not valid$c$);
create index if not exists event_coupons_event_id_idx on public.event_coupons (event_id);

-- ---------------------------------------------------------------------------
-- event_forms  (custom registration form fields)
-- ---------------------------------------------------------------------------
create table if not exists public.event_forms (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  field_type text not null default 'text',
  field_label text not null,
  field_required boolean not null default false,
  field_options text[] default '{}',
  field_order integer not null default 0,
  created_at timestamptz not null default now()
);
select public._ems_add_constraint('public.event_forms', 'event_forms_type_check',
  $c$check (field_type in ('text', 'email', 'number', 'textarea', 'select', 'checkbox')) not valid$c$);
create index if not exists event_forms_event_order_idx on public.event_forms (event_id, field_order);

-- ---------------------------------------------------------------------------
-- event_participants  (registrations, matched to students by email)
-- ---------------------------------------------------------------------------
create table if not exists public.event_participants (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  name text not null,
  email text not null,
  pass_type text not null default 'general',
  registration_status text not null default 'pending',
  registration_date timestamptz not null default now()
);
select public._ems_add_constraint('public.event_participants', 'event_participants_pass_check',
  $c$check (pass_type in ('general', 'vip', 'premium', 'waitlist')) not valid$c$);
select public._ems_add_constraint('public.event_participants', 'event_participants_status_check',
  $c$check (registration_status in ('pending', 'approved', 'rejected')) not valid$c$);
create index if not exists event_participants_event_id_idx on public.event_participants (event_id);
create index if not exists event_participants_email_idx    on public.event_participants (email);

-- ---------------------------------------------------------------------------
-- student_council / faculty_council
-- ---------------------------------------------------------------------------
create table if not exists public.student_council (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  role text not null,
  name text not null,
  email text not null,
  discipline text,
  semester text,
  stream text,
  year integer,
  association_with text
);
create index if not exists student_council_club_id_idx on public.student_council (club_id);

create table if not exists public.faculty_council (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  role text not null,
  name text not null,
  phone text not null default '',
  email text not null,
  department text,
  designation text,
  qualification text,
  experience integer
);
create index if not exists faculty_council_club_id_idx on public.faculty_council (club_id);

-- ---------------------------------------------------------------------------
-- after_event_reports
-- ---------------------------------------------------------------------------
create table if not exists public.after_event_reports (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.events (id) on delete cascade,
  submitted_by uuid references public.users (id) on delete set null,
  program_type text not null default '',
  other_program_type text,
  program_theme text not null default '',
  duration_hours numeric not null default 0,
  start_date date,
  end_date date,
  student_participants integer not null default 0,
  faculty_participants integer not null default 0,
  external_participants integer,
  expenditure_amount numeric,
  remark text,
  session_delivery_mode text not null default '',
  activity_lead_by text not null default '',
  objective text not null default '',
  benefits text not null default '',
  event_images text[],
  video_url text,
  event_video text,
  event_report text,
  permission_letter text,
  twitter_url text,
  instagram_url text,
  linkedin_url text,
  report_submitted boolean default false,
  media_uploaded boolean default false,
  social_media_promoted boolean default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- Older databases created this table before these columns existed.
alter table public.after_event_reports
  add column if not exists video_url text,
  add column if not exists permission_letter text,
  add column if not exists event_video text;
create index if not exists after_event_reports_event_id_idx     on public.after_event_reports (event_id);
create index if not exists after_event_reports_submitted_by_idx on public.after_event_reports (submitted_by);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
-- Tables that existed before this file may lack the timestamp columns.
do $$
declare
  t text;
begin
  foreach t in array array[
    'users', 'clubs', 'events', 'club_event_calendar', 'event_tickets',
    'event_coupons', 'after_event_reports'
  ] loop
    execute format('alter table public.%I add column if not exists created_at timestamptz not null default now()', t);
    execute format('alter table public.%I add column if not exists updated_at timestamptz not null default now()', t);
  end loop;
end $$;

create or replace trigger users_set_updated_at
  before update on public.users for each row execute function public.set_updated_at();
create or replace trigger clubs_set_updated_at
  before update on public.clubs for each row execute function public.set_updated_at();
create or replace trigger events_set_updated_at
  before update on public.events for each row execute function public.set_updated_at();
create or replace trigger club_event_calendar_set_updated_at
  before update on public.club_event_calendar for each row execute function public.set_updated_at();
create or replace trigger event_tickets_set_updated_at
  before update on public.event_tickets for each row execute function public.set_updated_at();
create or replace trigger event_coupons_set_updated_at
  before update on public.event_coupons for each row execute function public.set_updated_at();
create or replace trigger after_event_reports_set_updated_at
  before update on public.after_event_reports for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
-- users: read safe columns only; no writes from anon/authenticated.
alter table public.users enable row level security;
revoke all on public.users from anon, authenticated;
grant select (id, email, full_name, first_name, last_name, phone_number,
              avatar_url, role, created_at, updated_at)
  on public.users to anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_policies
                 where schemaname = 'public' and tablename = 'users'
                   and policyname = 'ems_users_read') then
    create policy ems_users_read on public.users
      for select to anon, authenticated using (true);
  end if;
end $$;

-- App tables: the browser (anon key) reads and writes these directly.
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
    execute format('grant select, insert, update, delete on public.%I to anon, authenticated', t);
    if not exists (select 1 from pg_policies
                   where schemaname = 'public' and tablename = t
                     and policyname = 'ems_app_access') then
      execute format(
        'create policy ems_app_access on public.%I for all to anon, authenticated using (true) with check (true)',
        t);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Storage buckets (all public-read)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values
  ('event-blueprints',   'event-blueprints',   true),
  ('event-assets',       'event-assets',       true),
  ('event-images',       'event-images',       true),
  ('event-reports',      'event-reports',      true),
  ('permission-letters', 'permission-letters', true),
  ('profile-avatars',    'profile-avatars',    true)
on conflict (id) do nothing;

do $$
begin
  if not exists (select 1 from pg_policies
                 where schemaname = 'storage' and tablename = 'objects'
                   and policyname = 'ems_public_read') then
    create policy ems_public_read on storage.objects
      for select to public
      using (bucket_id in ('event-blueprints', 'event-assets', 'event-images',
                           'event-reports', 'permission-letters', 'profile-avatars'));
  end if;

  -- After-event report uploads go straight from the browser with the anon key.
  if not exists (select 1 from pg_policies
                 where schemaname = 'storage' and tablename = 'objects'
                   and policyname = 'ems_report_uploads') then
    create policy ems_report_uploads on storage.objects
      for insert to anon, authenticated
      with check (bucket_id in ('event-images', 'event-reports', 'permission-letters'));
  end if;
end $$;
