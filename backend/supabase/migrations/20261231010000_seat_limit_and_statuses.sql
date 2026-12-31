-- Seat limit and event statuses (EMS-004, EMS-005).
--
-- 1. register_for_event checks events.max_participants while the event row is
--    locked. Before, only the API checked it, so students registering at the
--    same moment could all get in.
-- 2. events.status may hold 'under_review' and 'cancelled' on databases where
--    the column is text (the live one uses event_status_enum and already can).
--
-- Safe to run more than once. No rows are changed.

begin;

-- 1. Statuses --------------------------------------------------------------
alter table public.events drop constraint if exists events_status_check;
select public._ems_add_constraint('public.events', 'events_status_check',
  $c$check (status in ('draft', 'pending_approval', 'under_review', 'approved',
                       'rejected', 'cancelled')) not valid$c$);

-- 2. Seat limit ------------------------------------------------------------
-- One more optional argument, so the old version goes first. Callers that
-- pass four arguments keep working.
drop function if exists public.register_for_event(uuid, text, text, uuid);
create or replace function public.register_for_event(
  p_event_id  uuid,
  p_name      text,
  p_email     text,
  p_ticket_id uuid default null,
  -- True when team_create / team_join call this: the limit of a team event
  -- counts teams, and those functions check it themselves.
  p_in_team   boolean default false
)
returns table (
  id                  uuid,
  pass_type           text,
  registration_status text,
  registration_date   timestamptz,
  ticket_id           uuid,
  already_registered  boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email     text := lower(trim(p_email));
  v_name      text := nullif(trim(p_name), '');
  v_status    text;
  v_type      text;
  v_ends_at   timestamptz;
  v_capacity  integer;
  v_max       integer;
  v_part      text;
  v_tickets   integer;
  v_taken     integer;
  v_pass      text;
  v_reg       text;
  v_ticket    uuid := null;
  v_tk_class  text;
  v_tk_left   integer;
  v_new_id    uuid;
begin
  if v_email is null or v_email = '' then
    raise exception 'EMAIL_REQUIRED';
  end if;

  -- Lock the event row: registrations for one event run one at a time.
  select e.status::text, e.event_type::text,
         coalesce(e.end_datetime, e.start_datetime), e.estimated_participants,
         e.max_participants, e.participation
    into v_status, v_type, v_ends_at, v_capacity, v_max, v_part
    from public.events e
   where e.id = p_event_id
     for update;

  if not found then
    raise exception 'EVENT_NOT_FOUND';
  end if;

  -- Already registered: hand back the existing row, change nothing.
  return query
    select p.id, p.pass_type::text, p.registration_status::text,
           p.registration_date, p.ticket_id, true
      from public.event_participants p
     where p.event_id = p_event_id and lower(p.email) = v_email
     limit 1;
  if found then
    return;
  end if;

  if v_status is distinct from 'approved' then
    raise exception 'EVENT_NOT_OPEN';
  end if;
  if v_ends_at is not null and v_ends_at < now() then
    raise exception 'EVENT_ENDED';
  end if;

  -- The hard seat limit. Counted under the row lock above, so two students
  -- can't both take the last seat.
  if coalesce(v_max, 0) > 0 and not p_in_team
     and v_part is distinct from 'team' then
    select count(*) into v_taken
      from public.event_participants p
     where p.event_id = p_event_id and p.pass_type::text <> 'waitlist';
    if v_taken >= v_max then
      raise exception 'EVENT_FULL';
    end if;
  end if;

  select count(*) into v_tickets
    from public.event_tickets t where t.event_id = p_event_id;

  if v_tickets > 0 then
    if p_ticket_id is null then
      raise exception 'TICKET_REQUIRED';
    end if;

    select t.ticket_class::text, t.available_quantity - t.sold_quantity
      into v_tk_class, v_tk_left
      from public.event_tickets t
     where t.id = p_ticket_id and t.event_id = p_event_id
       for update;
    if not found then
      raise exception 'TICKET_NOT_FOUND';
    end if;

    v_ticket := p_ticket_id;
    if v_tk_left > 0 then
      v_pass := v_tk_class;
      update public.event_tickets
         set sold_quantity = sold_quantity + 1
       where event_tickets.id = p_ticket_id;
    else
      v_pass := 'waitlist';
    end if;
  else
    select count(*) into v_taken
      from public.event_participants p
     where p.event_id = p_event_id and p.pass_type::text <> 'waitlist';
    if coalesce(v_capacity, 0) > 0 and v_taken >= v_capacity then
      v_pass := 'waitlist';
    else
      v_pass := 'general';
    end if;
  end if;

  if v_pass = 'waitlist' or v_type = 'paid' then
    v_reg := 'pending';
  else
    v_reg := 'approved';
  end if;

  execute format(
    'insert into public.event_participants
       (event_id, name, email, pass_type, registration_status, registration_date, ticket_id)
     values (%L, %L, %L, %L, %L, now(), %L)
     returning id',
    p_event_id, coalesce(v_name, split_part(v_email, '@', 1)), v_email,
    v_pass, v_reg, v_ticket)
  into v_new_id;

  return query
    select p.id, p.pass_type::text, p.registration_status::text,
           p.registration_date, p.ticket_id, false
      from public.event_participants p
     where p.id = v_new_id;
end;
$$;

revoke all on function
  public.register_for_event(uuid, text, text, uuid, boolean) from public;
revoke all on function
  public.register_for_event(uuid, text, text, uuid, boolean)
  from anon, authenticated;
grant execute on function
  public.register_for_event(uuid, text, text, uuid, boolean) to service_role;

-- 3. Teams: same as before, but tell register_for_event it is a team -------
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
                                   p_ticket_id, true) r;
  update public.event_participants set team_id = v_team where id = v_reg;

  insert into public.event_team_members (team_id, event_id, email, name, role)
  values (v_team, p_event_id, v_email, nullif(trim(p_name), ''), 'leader');

  return v_team;
end;
$$;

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
                                   p_ticket_id, true) r;
  update public.event_participants set team_id = v_team where id = v_reg;

  insert into public.event_team_members (team_id, event_id, email, name, role)
  values (v_team, p_event_id, v_email, nullif(trim(p_name), ''), 'member');

  return v_team;
end;
$$;

commit;

-- Let the API see the new signature right away.
notify pgrst, 'reload schema';
