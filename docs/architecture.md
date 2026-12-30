# Architecture & Development Guide

> Consolidated from `WARP.md`. Kept verbatim where accurate; outdated paths
> updated to reflect the refactored codebase.

## Project Overview

**Event Management System (EMS)** — built with Next.js 15 (App Router),
TypeScript, Supabase, and NextAuth.js. Manages events for clubs across two
hosting models:

- **IIC-hosted** — events managed by IIC (Innovation and Incubation Center);
  clubs have restricted access (report submission only).
- **Self-hosted** — created and managed by clubs with full control.

---

## Tech Stack

| Layer     | Choice                                                  |
| --------- | ------------------------------------------------------- |
| Frontend  | Next.js 15 (App Router), React 19, TypeScript           |
| UI        | Tailwind CSS 4, Radix UI, shadcn/ui                     |
| Database  | Supabase (PostgreSQL)                                   |
| Auth      | NextAuth.js v4 (Credentials provider, bcrypt passwords) |
| Animation | Motion (Framer Motion successor)                        |
| Icons     | Lucide React, Tabler Icons                              |

---

## Two apps

```
browser ──► frontend :3000 ──► load balancer :4000 ──► backend process 1
            (pages only)       (npm start)        ├──► backend process 2 …
                                                  │         │
                                                  └ cache   └──► Supabase
```

```
./                     Frontend (Next.js)
├── app/               Pages
├── components/        React components
├── lib/               Browser code and rules shared with the backend
│   ├── backend.ts        How server-rendered pages ask who is signed in
│   └── session-state.ts  Keeps loaded pages in memory until a hard refresh
├── types/             Types (types/api.ts = shape of API replies)
└── backend/           Backend (Next.js, API only)
    ├── app/api/          API routes
    ├── app/sb/           Read-only door to public Supabase data
    ├── lib/              Database, auth and business rules
    ├── lib/security/     Login limit, cross-site check, public-read rules
    ├── middleware.ts     Runs before every request
    ├── server/           Load balancer, cache, rate limit
    ├── scripts/          Load test, set-password
    ├── supabase/         Migrations and seed
    └── .env              The only place with keys
```

Some rules (event stages, form checks, types) are needed by both apps and exist
in both. After changing one, copy it to the other;
`tests/shared-files.test.ts` fails when they differ.

## Security

- **Keys** exist only in `backend/.env`. The browser never gets a Supabase
  address or key.
- **/sb** forwards reads of a short list of public tables and files, nothing
  else (`lib/security/public-read.ts`).
- **Roles** are read from the database on every API request, never trusted from
  the browser.
- **Passwords**: bcrypt; 8 wrong tries per account and address pause sign-in
  for 15 minutes.
- **Cross-site requests** that change something are refused in `middleware.ts`,
  on top of SameSite cookies.
- **Uploads**: 5 MB, images, PDFs and similar only; never run as a page.
- **Headers**: content security policy, no framing, HSTS (`next.config.ts`).
- The backend listens on 127.0.0.1. Put only the frontend on the internet,
  behind HTTPS.

Known gap: sign-up does not check that the person owns the email address.

## Load and speed

- `npm start` in `backend/` runs the load balancer. It starts several processes
  (`BACKEND_WORKERS`), sends each request to the least busy one, replaces any
  that crash or hang, and limits floods.
- Public lists are kept for `PUBLIC_CACHE_SECONDS` (10) and dropped as soon as
  anything changes through the backend. Changes made directly in Supabase show
  after those seconds.
- `http://127.0.0.1:4000/lb-status` shows each process.
- One load balancer runs on one computer. For several computers, run it on each
  behind the hosting service's own balancer; the login limit and cache are then
  counted per computer.

---

## Key Architectural Patterns

### Event lifecycle

1. Club submits event via `POST /api/events/create` (auth + ownership checks).
2. Event starts in `status: "pending_approval"`.
3. Admin approves/rejects via the admin panel.
4. After the event the club submits an after-event report (3-step stepper).

### Authentication flow

- NextAuth `CredentialsProvider` with bcrypt passwords (`backend/lib/auth`).
- User's UUID is a deterministic `uuidv5` of their email (`lib/utils/id.ts`).
- `session.user.id` is typed in `types/next-auth.d.ts` — no casts needed.
- All API routes guard with `getServerSession(authOptions)`.

### Authorization model

- Storage upload/delete: path must start with `${session.user.id}/`.
- Event creation: `clubs.user_id` must match the session user.
- Admin routes: checked via user role stored in `public.users`.

### Supabase clients

| Client               | File                            | Key                                     |
| -------------------- | ------------------------------- | --------------------------------------- |
| Browser (public)     | `lib/supabase/browserClient.ts` | None: goes through `/sb`, which adds it |
| Admin (service role) | `backend/lib/supabase/admin.ts` | `SUPABASE_SERVICE_ROLE_KEY`             |

---

## API Routes

| Route                  | Method      | Auth                     | Description                          |
| ---------------------- | ----------- | ------------------------ | ------------------------------------ |
| `/api/events/create`   | POST        | Session + club ownership | Create event with PDF blueprint      |
| `/api/storage/upload`  | POST        | Session + path ownership | Upload user file to allowed bucket   |
| `/api/storage/delete`  | POST        | Session + path ownership | Delete user file from allowed bucket |
| `/api/me`              | GET / PATCH | Session                  | Read / update own profile            |
| `/api/partner/convert` | PATCH       | Session                  | Promote own account to club role     |

All routes use shared helpers from `lib/api/response.ts` (`ok`, `created`,
`unauthorized`, `forbidden`, `validationError`, etc.) and validate inputs with
Zod schemas from `lib/api/schemas.ts`.

---

## Environment Variables

See `backend/.env.example`. The frontend has only optional, non-secret settings
(`.env.example`).

---

## Common Dev Commands

See the [README](../README.md#quick-start).

---

## Database Migrations

Migration files live in `backend/supabase/migrations/`. Run them in the Supabase SQL
Editor or via the Supabase CLI:

```bash
supabase db push
```

After running all migrations, regenerate types:

```bash
supabase gen types typescript --local > types/database.ts
```

---

## Styling Conventions

- Tailwind classes; dark mode via `class` strategy (`next-themes`).
- Custom palette: primary `#F4A4BF`, secondary `#A652BC`.
- shadcn/ui "New York" style (`components.json`).

---

## Testing Events (Manual)

1. Sign up → verify a club account exists in `public.clubs`.
2. Create a self-hosted event (PDF ≤ 200 KB) → confirm `status: pending_approval`.
3. Approve via admin panel → confirm card shows in club dashboard.
4. Submit after-event report (all 3 steps) → check `after_event_reports` row.
5. Add an IIC event to calendar → verify it appears in the Calendar tab.
