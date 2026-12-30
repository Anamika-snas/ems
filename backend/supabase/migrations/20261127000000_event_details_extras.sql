-- ============================================================================
-- Event details extras (organizer "Basic info" / "About" form)
--
-- Run AFTER 20261123000000_base_schema.sql. Safe to re-run. Additive only:
-- new nullable columns, no data changes. Until this runs, the organizer
-- form still saves the original columns and says these weren't stored.
-- ============================================================================

alter table public.events
  add column if not exists short_name text,
  add column if not exists slug       text,
  add column if not exists timezone   text default 'Asia/Kolkata',
  add column if not exists event_mode text default 'in_person',
  add column if not exists currency   text default 'INR',
  add column if not exists keywords   text,
  add column if not exists website    text;

select public._ems_add_constraint('public.events', 'events_event_mode_check',
  $c$check (event_mode in ('in_person', 'online', 'hybrid')) not valid$c$);

-- Public event URLs must be unique when set.
create unique index if not exists events_slug_key
  on public.events (lower(slug)) where slug is not null;
