-- College student details on attendance and winners.
--
-- branch         short name such as CSE, ECE, CSE (AI&ML)
-- year_of_study  1–4 at the time of the event
-- section        A, B, C … as the club enters it
--
-- Branch and year are filled from the roll number when not typed in
-- (lib/college/roll.ts). Used by the admin's semester / academic-year reports.
--
-- Additive only: nullable columns and indexes; no rows change.

alter table public.event_attendance
  add column if not exists branch text,
  add column if not exists year_of_study smallint
    check (year_of_study between 1 and 4),
  add column if not exists section text;

alter table public.event_winners
  add column if not exists branch text,
  add column if not exists year_of_study smallint
    check (year_of_study between 1 and 4),
  add column if not exists section text;

create index if not exists event_attendance_branch_idx
  on public.event_attendance (branch);
