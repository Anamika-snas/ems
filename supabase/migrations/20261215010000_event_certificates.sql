-- Certificates a club issues for one of its events.
--
-- A club generates drafts (participation for attendees, winner for the
-- results list), previews them, then publishes. Students see published
-- certificates that match their email or roll number. The certificate
-- itself is drawn by the app from these fields and the chosen template;
-- no files are stored.
--
-- Only the server (service role) reads and writes this table.
--
-- Additive: one new table. Safe to re-run.
-- Undo: drop table public.event_certificates;

begin;

create table if not exists public.event_certificates (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  club_id uuid references public.clubs (id) on delete set null,
  participant_name text not null check (length(trim(participant_name)) > 0),
  participant_email text,
  roll_no text,
  kind text not null default 'participation'
    check (kind in ('participation', 'winner')),
  position text,
  template text not null default 'classic'
    check (template in ('classic', 'modern', 'minimal')),
  serial text not null,
  status text not null default 'draft'
    check (status in ('draft', 'published')),
  issued_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index if not exists event_certificates_serial_key
  on public.event_certificates (serial);
-- One certificate of each kind per person per event (by roll, else name).
create unique index if not exists event_certificates_person_key
  on public.event_certificates
  (event_id, kind, lower(coalesce(roll_no, participant_name)));
create index if not exists event_certificates_event_idx
  on public.event_certificates (event_id, status);
create index if not exists event_certificates_email_idx
  on public.event_certificates (lower(participant_email));
create index if not exists event_certificates_roll_idx
  on public.event_certificates (lower(roll_no));

-- Private: server only.
alter table public.event_certificates enable row level security;
revoke all on public.event_certificates from anon, authenticated;

commit;
