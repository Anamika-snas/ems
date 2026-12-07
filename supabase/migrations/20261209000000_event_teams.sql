-- Teams for team events (events.participation = 'team').
--
-- A student creates a team and gets an invite code; teammates join with
-- the code from their own accounts, so every member is a real, signed-in,
-- eligible student. Each member also gets a normal registration row
-- (event_participants.team_id points at the team).
--
-- The size checks and writes run in the functions below, holding a lock on
-- the event / team row, so two students can't take the last place at once.
-- Only the server (service role) may call them.
--
-- Additive: two new tables, one new nullable column, three functions.

begin;

-- 1. Tables ---------------------------------------------------------------
create table if not exists public.event_teams (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  name text not null,
  invite_code text not null,
  leader_email text not null,
  created_at timestamptz not null default now()
);
create unique index if not exists event_teams_name_key
  on public.event_teams (event_id, lower(name));
create unique index if not exists event_teams_code_key
  on public.event_teams (invite_code);
create index if not exists event_teams_event_idx
  on public.event_teams (event_id);

create table if not exists public.event_team_members (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null
    references public.event_teams (id) on delete cascade,
  event_id uuid not null,
  email text not null,
  name text,
  role text not null default 'member'
    check (role in ('leader', 'member')),
  joined_at timestamptz not null default now()
);
-- One team per student per event.
create unique index if not exists event_team_members_event_email_key
  on public.event_team_members (event_id, lower(email));
create index if not exists event_team_members_team_idx
  on public.event_team_members (team_id);

alter table public.event_participants
  add column if not exists team_id uuid;
do $$
begin
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.event_participants'::regclass
                   and conname = 'event_participants_team_id_fkey') then
    alter table public.event_participants
      add constraint event_participants_team_id_fkey
      foreign key (team_id) references public.event_teams (id)
      on delete set null not valid;
  end if;
end $$;

-- Private: only the server reads and writes teams.
alter table public.event_teams enable row level security;
alter table public.event_team_members enable row level security;
revoke all on public.event_teams from anon, authenticated;
revoke all on public.event_team_members from anon, authenticated;

-- 2. team_create ----------------------------------------------------------
-- Make a team, register its leader. Returns the team id.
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

-- 3. team_join ------------------------------------------------------------
-- Join a team by its invite code. Returns the team id.
create or replace function public.team_join(
  p_event_id  uuid,
  p_code      text,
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
  v_team   uuid;
  v_max    integer;
  v_count  integer;
  v_reg    uuid;
begin
  select t.id into v_team
    from public.event_teams t
   where t.event_id = p_event_id
     and t.invite_code = upper(trim(p_code))
     for update;
  if not found then
    raise exception 'TEAM_NOT_FOUND';
  end if;

  if exists (select 1 from public.event_team_members m
              where m.event_id = p_event_id
                and lower(m.email) = v_email) then
    raise exception 'ALREADY_IN_TEAM';
  end if;

  select e.team_max into v_max from public.events e where e.id = p_event_id;
  select count(*) into v_count
    from public.event_team_members m where m.team_id = v_team;
  if v_max is not null and v_count >= v_max then
    raise exception 'TEAM_FULL';
  end if;

  select r.id into v_reg
    from public.register_for_event(p_event_id, p_name, v_email,
                                   p_ticket_id) r;
  update public.event_participants set team_id = v_team where id = v_reg;

  insert into public.event_team_members (team_id, event_id, email, name, role)
  values (v_team, p_event_id, v_email, nullif(trim(p_name), ''), 'member');

  return v_team;
end;
$$;

-- 4. team_leave -----------------------------------------------------------
-- p_member = who leaves (null = the caller). The caller must be that
-- member, or the team leader removing someone. A leader can only leave
-- once alone; the empty team is then removed.
create or replace function public.team_leave(
  p_event_id uuid,
  p_email    text,
  p_member   text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller text := lower(trim(p_email));
  v_target text := lower(trim(coalesce(p_member, p_email)));
  v_team   uuid;
  v_role   text;
  v_leader text;
  v_count  integer;
begin
  select m.team_id, m.role into v_team, v_role
    from public.event_team_members m
   where m.event_id = p_event_id and lower(m.email) = v_target;
  if not found then
    return false;
  end if;

  select lower(t.leader_email) into v_leader
    from public.event_teams t where t.id = v_team for update;

  if v_caller <> v_target and v_caller <> v_leader then
    raise exception 'NOT_TEAM_LEADER';
  end if;

  select count(*) into v_count
    from public.event_team_members m where m.team_id = v_team;
  if v_role = 'leader' and v_count > 1 then
    raise exception 'LEADER_HAS_MEMBERS';
  end if;

  -- Raises EVENT_ENDED after the event; nothing changes then.
  perform public.cancel_event_registration(p_event_id, v_target);
  delete from public.event_team_members m
   where m.team_id = v_team and lower(m.email) = v_target;
  if v_role = 'leader' then
    delete from public.event_teams t where t.id = v_team;
  end if;
  return true;
end;
$$;

-- 5. Server only ----------------------------------------------------------
revoke all on function
  public.team_create(uuid, text, text, text, uuid) from public;
revoke all on function
  public.team_create(uuid, text, text, text, uuid) from anon, authenticated;
revoke all on function
  public.team_join(uuid, text, text, text, uuid) from public;
revoke all on function
  public.team_join(uuid, text, text, text, uuid) from anon, authenticated;
revoke all on function
  public.team_leave(uuid, text, text) from public;
revoke all on function
  public.team_leave(uuid, text, text) from anon, authenticated;
grant execute on function
  public.team_create(uuid, text, text, text, uuid) to service_role;
grant execute on function
  public.team_join(uuid, text, text, text, uuid) to service_role;
grant execute on function
  public.team_leave(uuid, text, text) to service_role;

commit;
