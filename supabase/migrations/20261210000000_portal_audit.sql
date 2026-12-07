-- Portal audit: categories the admin manages, full event form fields,
-- student details on registrations, announcements and audit logs.
--
-- Additive: new tables, new nullable columns, wider checks. The old
-- category check is replaced by a link to event_categories; every old
-- category value is kept as a category, so no event data changes.

begin;

-- 1. Event categories (admin managed) -------------------------------------
create table if not exists public.event_categories (
  slug text primary key,
  label text not null,
  sort_order smallint not null default 100,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.event_categories (slug, label, sort_order) values
  ('hackathon', 'Hackathon', 1),
  ('technical', 'Technical Event', 2),
  ('cultural', 'Cultural Event', 3),
  ('workshop', 'Workshop', 4),
  ('seminar', 'Seminar', 5),
  ('webinar', 'Webinar', 6),
  ('competition', 'Competition', 7),
  ('sports', 'Sports Event', 8),
  ('symposium', 'Symposium', 9),
  ('conference', 'Conference', 10),
  ('entrepreneurship', 'Entrepreneurship / Startup Event', 11),
  ('other', 'Other', 99)
on conflict (slug) do nothing;

-- Older values from the first lifecycle migration: kept so existing
-- events stay valid, hidden from new events.
insert into public.event_categories (slug, label, sort_order, is_active)
values
  ('technical_competition', 'Technical Competition', 50, false),
  ('tech_talk', 'Tech Talk', 51, false),
  ('bootcamp', 'Bootcamp', 52, false)
on conflict (slug) do nothing;

alter table public.event_categories enable row level security;
revoke all on public.event_categories from anon, authenticated;
grant select on public.event_categories to anon, authenticated;
drop policy if exists ems_public_read_categories on public.event_categories;
create policy ems_public_read_categories on public.event_categories
  for select to anon, authenticated using (true);

alter table public.events drop constraint if exists events_category_check;
alter table public.events drop constraint if exists events_category_fkey;
alter table public.events
  add constraint events_category_fkey
  foreign key (category) references public.event_categories (slug)
  on update cascade not valid;

-- 2. Event form fields ----------------------------------------------------
alter table public.events
  add column if not exists event_scope text,
  add column if not exists payment_instructions text,
  add column if not exists guidelines text,
  add column if not exists required_materials text,
  add column if not exists judging_criteria text,
  add column if not exists additional_instructions text,
  add column if not exists faqs jsonb not null default '[]'::jsonb;

alter table public.events drop constraint if exists events_scope_check;
alter table public.events add constraint events_scope_check
  check (event_scope is null or event_scope in (
    'intra_college', 'inter_college', 'open')) not valid;

-- Individual, team, or both.
alter table public.events drop constraint if exists events_participation_check;
alter table public.events add constraint events_participation_check
  check (participation in ('individual', 'team', 'both')) not valid;

-- 3. Student details on each registration ---------------------------------
alter table public.event_participants
  add column if not exists roll_no text,
  add column if not exists department text,
  add column if not exists branch text,
  add column if not exists year_of_study smallint,
  add column if not exists section text,
  add column if not exists phone text;

alter table public.users
  add column if not exists section text;

-- 4. Announcements --------------------------------------------------------
-- club_id null = college-wide (admin). Set = a club's notice, shown to
-- students registered for that club's events (or one event).
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  audience text not null default 'all'
    check (audience in ('all', 'students', 'clubs')),
  club_id uuid references public.clubs (id) on delete cascade,
  event_id uuid references public.events (id) on delete cascade,
  created_by uuid,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists announcements_club_idx
  on public.announcements (club_id);
create index if not exists announcements_created_idx
  on public.announcements (created_at desc);
alter table public.announcements enable row level security;
revoke all on public.announcements from anon, authenticated;

-- 5. Audit log ------------------------------------------------------------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  actor_email text,
  actor_role text,
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_created_idx
  on public.audit_logs (created_at desc);
alter table public.audit_logs enable row level security;
revoke all on public.audit_logs from anon, authenticated;

-- 6. Teams also for "both" events (same function, wider check) ---------
create or replace function public.team_create(
  p_event_id  uuid,
  p_team_name text,
  p_email     text,
  p_name      text,
  p_ticket_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email  text := lower(trim(p_email));
  v_tname  text := nullif(trim(p_team_name), '');
  v_part   text;
  v_max    integer;
  v_teams  integer;
  v_code   text;
  v_team   uuid;
  v_reg    uuid;
begin
  if v_tname is null then
    raise exception 'TEAM_NAME_REQUIRED';
  end if;

  select e.participation, e.max_participants
    into v_part, v_max
    from public.events e
   where e.id = p_event_id
     for update;
  if not found then
    raise exception 'EVENT_NOT_FOUND';
  end if;
  if v_part is null or v_part not in ('team', 'both') then
    raise exception 'NOT_TEAM_EVENT';
  end if;

  if exists (select 1 from public.event_team_members m
              where m.event_id = p_event_id
                and lower(m.email) = v_email) then
    raise exception 'ALREADY_IN_TEAM';
  end if;
  if exists (select 1 from public.event_teams t
              where t.event_id = p_event_id
                and lower(t.name) = lower(v_tname)) then
    raise exception 'TEAM_NAME_TAKEN';
  end if;

  -- For team events, max_participants counts teams.
  select count(*) into v_teams
    from public.event_teams t where t.event_id = p_event_id;
  if coalesce(v_max, 0) > 0 and v_teams >= v_max then
    raise exception 'TEAMS_FULL';
  end if;

  loop
    v_code := upper(substr(md5(random()::text
                               || clock_timestamp()::text), 1, 6));
    exit when not exists (select 1 from public.event_teams t
                           where t.invite_code = v_code);
  end loop;

  insert into public.event_teams (event_id, name, invite_code, leader_email)
  values (p_event_id, v_tname, v_code, v_email)
  returning id into v_team;

  select r.id into v_reg
    from public.register_for_event(p_event_id, p_name, v_email,
                                   p_ticket_id) r;
  update public.event_participants set team_id = v_team where id = v_reg;

  insert into public.event_team_members (team_id, event_id, email, name, role)
  values (v_team, p_event_id, v_email, nullif(trim(p_name), ''), 'leader');

  return v_team;
end;
$$;

commit;
