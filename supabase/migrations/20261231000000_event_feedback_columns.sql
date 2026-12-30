-- event_feedback: add the columns the feedback pages use.
--
-- The table already existed with an older shape (rating, comment), so
-- "create table if not exists" in 20261218000000_student_portal.sql skipped
-- it and every feedback read and save has failed since.
--
-- The old columns stay, for anything else that uses them; rating is no longer
-- required because the new form saves "overall" instead. The scores a student
-- must give are enforced by the API.
--
-- Additive only, safe to re-run. Undo:
--   alter table public.event_feedback drop column overall,
--     drop column organization, drop column speaker, drop column venue,
--     drop column comments, drop column anonymous;
--   drop index if exists public.event_feedback_once_idx;

begin;

alter table public.event_feedback
  add column if not exists overall smallint check (overall between 1 and 5),
  add column if not exists organization smallint
    check (organization between 1 and 5),
  add column if not exists speaker smallint check (speaker between 1 and 5),
  add column if not exists venue smallint check (venue between 1 and 5),
  add column if not exists comments text not null default ''
    check (length(comments) <= 2000),
  add column if not exists anonymous boolean not null default false;

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'event_feedback'
      and column_name = 'rating'
  ) then
    alter table public.event_feedback alter column rating drop not null;
  end if;
end $$;

-- One answer per student per event.
create unique index if not exists event_feedback_once_idx
  on public.event_feedback (event_id, user_id);

-- Server routes only, like the rest of the student portal tables.
alter table public.event_feedback enable row level security;
revoke all on public.event_feedback from anon, authenticated;

commit;

notify pgrst, 'reload schema';
