-- Scheduled go-live for events.
--
-- events.publish_at: the moment an approved event starts showing on the
-- public website. null = show as soon as it is approved (old behaviour).
-- An approved event with a future publish_at stays hidden until then.
--
-- Additive only: one nullable column and an index; no rows change.

alter table public.events
  add column if not exists publish_at timestamptz;

create index if not exists events_status_publish_at_idx
  on public.events (status, publish_at);
