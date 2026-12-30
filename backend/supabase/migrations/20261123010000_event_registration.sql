-- ============================================================================
-- Event registration
--
-- Run AFTER 20261123000000_base_schema.sql. Safe to re-run.
--
-- register_for_event / cancel_event_registration do the seat check and the
-- write in one transaction while holding a lock on the event row, so two
-- students can never take the last seat at the same time. Only the server
-- (service-role key, app/api/events/[id]/registration) may call them.
--
-- Rules:
--   * only approved events that have not ended accept registrations
--   * one registration per (event, email)
--   * event has tickets  -> student picks one; seat comes from that ticket
--   * no tickets         -> capacity = events.estimated_participants
--                           (null or 0 = unlimited)
--   * no seat left       -> pass_type 'waitlist', status 'pending'
--                           (club promotes them from the Participants page)
--   * paid event         -> status 'pending' until the club confirms payment
--   * free event         -> status 'approved'
-- Values are written through dynamic SQL literals so this works whether the
-- live columns are text or Postgres enums.
-- ============================================================================

-- Which ticket the seat came from, so cancelling can give it back.
alter table public.event_participants
  add column if not exists ticket_id uuid;

do $$
begin
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.event_participants'::regclass
                   and conname = 'event_participants_ticket_id_fkey') then
    alter table public.event_participants
      add constraint event_participants_ticket_id_fkey
      foreign key (ticket_id) references public.event_tickets (id)
      on delete set null not valid;
  end if;
end $$;

-- One registration per student per event. Skipped (with a notice) if old
-- duplicate rows exist; the function below still refuses new duplicates.
do $$
begin
  create unique index if not exists event_participants_event_email_uniq
    on public.event_participants (event_id, lower(email));
exception when unique_violation then
  raise notice 'event_participants has duplicate (event_id, email) rows; unique index skipped.';
end $$;

-- ---------------------------------------------------------------------------
-- register_for_event
-- ---------------------------------------------------------------------------
create or replace function public.register_for_event(
  p_event_id  uuid,
  p_name      text,
  p_email     text,
  p_ticket_id uuid default null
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
         coalesce(e.end_datetime, e.start_datetime), e.estimated_participants
    into v_status, v_type, v_ends_at, v_capacity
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

-- ---------------------------------------------------------------------------
-- cancel_event_registration
-- ---------------------------------------------------------------------------
create or replace function public.cancel_event_registration(
  p_event_id uuid,
  p_email    text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email   text := lower(trim(p_email));
  v_ends_at timestamptz;
  v_pass    text;
  v_ticket  uuid;
begin
  select coalesce(e.end_datetime, e.start_datetime)
    into v_ends_at
    from public.events e
   where e.id = p_event_id
     for update;
  if not found then
    raise exception 'EVENT_NOT_FOUND';
  end if;
  if v_ends_at is not null and v_ends_at < now() then
    raise exception 'EVENT_ENDED';
  end if;

  delete from public.event_participants p
   where p.event_id = p_event_id and lower(p.email) = v_email
  returning p.pass_type::text, p.ticket_id into v_pass, v_ticket;

  if not found then
    return false;
  end if;

  -- Give the seat back to its ticket.
  if v_ticket is not null and v_pass <> 'waitlist' then
    update public.event_tickets
       set sold_quantity = greatest(sold_quantity - 1, 0)
     where event_tickets.id = v_ticket;
  end if;
  return true;
end;
$$;

-- Registrations are created and cancelled only through the functions above.
-- The browser still reads them and the club page still approves/rejects.
revoke insert, delete on public.event_participants from anon, authenticated;

-- Server only: the browser (anon key) must not call these.
revoke all on function public.register_for_event(uuid, text, text, uuid) from public, anon, authenticated;
revoke all on function public.cancel_event_registration(uuid, text) from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.register_for_event(uuid, text, text, uuid) to service_role;
    grant execute on function public.cancel_event_registration(uuid, text) to service_role;
  end if;
end $$;
