-- Club public page: what a club shows on /clubs/<name>.
-- One jsonb column (cover, tagline, gallery, links, accent, section order).
-- Shape and limits: lib/clubs/page-settings.ts (normalised on read and save).
-- Additive and safe to re-run. Undo: alter table public.clubs drop column page;
alter table public.clubs
  add column if not exists page jsonb not null default '{}'::jsonb;
