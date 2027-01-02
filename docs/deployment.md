# Putting EMS on a server

Two apps are released together: the **frontend** (repo root, pages only) and the
**backend** (`backend/`, API, load balancer, the only place with keys).

## Before every release

1. CI is green on the commit (`lint`, `typecheck`, `test`, `build`, both apps).
2. The temporary test sign-in is gone: `git grep TEMP-DEV-LOGIN` finds nothing,
   and `DEV_SKIP_LOGIN` is not set on the server.
3. Take a database backup (below), then run the new migrations.

## Settings

| Where          | Name                                                             | Value                                                                          |
| -------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Frontend build | `BACKEND_URL`                                                    | Address of the backend, reachable from the frontend server                     |
| Frontend build | `SITE_URL`                                                       | `https://…` address people open; used in share links, `robots.txt` and sitemap |
| Backend        | `NEXTAUTH_URL`                                                   | The same public address                                                        |
| Backend        | `NEXTAUTH_SECRET`                                                | Long random text. Changing it signs everyone out                               |
| Backend        | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | From the Supabase project. The service key must never reach the frontend       |

Both frontend values are read while building, so build again after a change. The
other backend settings are listed in `backend/.env.example`.

## Database

Run the files in `backend/supabase/migrations/` in name order, with
`supabase db push` or one by one in the SQL editor. All of them can be run again.
`backend/supabase/archive/` holds older one-off scripts that are already part of
the numbered files; don't run those.

Do not run `seed.sql` or `seed.mjs` on a live project: they make demo accounts.

**Backup.** Check in Supabase → Database → Backups that daily backups are on for
your plan. Before a migration, also take a copy yourself:

```bash
supabase db dump --db-url "$DATABASE_URL" -f schema.sql
supabase db dump --db-url "$DATABASE_URL" --data-only -f data.sql
```

Keep the copies private: they hold student names, emails and phone numbers.
Uploaded files (Storage) are not part of a database backup.

**Restore.** Restore into a new, empty project first, run `schema.sql`, then
`data.sql`, point a test copy of the backend at it and sign in. Try this once
before go-live, so you know that it works and how long it takes.

## Start and check

```bash
cd backend && npm ci && npm run build && npm start   # port 4000
npm ci && npm run build && npm start                 # port 3000
```

- `GET /api/health` answers `{"ok":true}`; 503 means the database does not
  answer. Point your uptime monitor at it.
- Sign in as a student, a club and an admin; open one event.

## Roll back

Release the previous commit of both apps. Migrations only add columns, tables,
indexes and rules, so the previous version keeps working on the newer database.
Restore a backup only when data itself is damaged: everything saved after the
backup is lost.
