# EMS — Event Management System

Next.js 15 + TypeScript + Supabase + NextAuth.js platform for managing club
events with IIC-hosted and self-hosted event flows.

EMS is two apps:

| App      | Folder     | Address               | Holds                                                    |
| -------- | ---------- | --------------------- | -------------------------------------------------------- |
| Frontend | `./`       | http://localhost:3000 | Pages only. No keys, no `.env`                           |
| Backend  | `backend/` | http://127.0.0.1:4000 | Every API route, the database access and the only `.env` |

The browser only talks to the frontend, which passes `/api/*` and `/sb/*` on
to the backend.

## Quick start

First time only:

```powershell
cd backend
cp .env.example .env         # fill in your keys
npm install
cd ..
npm install
```

Then start both apps with one command:

```powershell
npm run dev                  # site on :3000, backend on :4000
```

Open http://localhost:3000. `npm run dev` prepares each page the first time it
is opened, so it feels slow. To run it at full speed, with the load balancer:

```powershell
# Terminal 1
cd backend
npm run build
npm start                    # load balancer + several backend processes

# Terminal 2
npm run build
npm start
```

### Equinox chatbot

**Ask EMS** reads the public EMS event catalog using the site's Supabase URL
and anonymous key. It retrieves approved, published events for each question,
including events published since the previous message. It answers with the
listing’s published details and links to the event page. For generated answers
to open-ended questions, set `EMS_CHAT_GEMINI_API_KEY` and `EMS_CHAT_GEMINI_MODEL`
in `backend/.env`. The generator receives the question and the
matched event’s public details. Without Gemini, the assistant uses published
fields and relevant excerpts. The built-in Equinox
FAQ covers the summit overview, dates, venue, and sub-events. To enable the
full companion `ems-chatbot` backend locally, run these commands from the EMS
root in a separate PowerShell window.

```powershell
cd ems-chatbot/backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Set `EQUINOX_CHAT_API_URL=http://127.0.0.1:8000` in `backend/.env`
to use that backend. For a hosted EMS instance, set it to the
reachable backend URL. Configure Gemini or Supabase in the chatbot backend's
environment if those services are needed.

## Documentation

| Doc                                                              | Description                                                                           |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| [docs/architecture.md](docs/architecture.md)                     | Tech stack, directory layout, auth & auth-z model, API routes, env vars, dev commands |
| [docs/deployment.md](docs/deployment.md)                         | Release steps, server settings, migrations, backup, restore, roll back                |
| [docs/club-dashboard.md](docs/club-dashboard.md)                 | Club dashboard structure, Calendar tab, DB schema for `club_event_calendar`           |
| [docs/supabase-storage-setup.md](docs/supabase-storage-setup.md) | Storage buckets, RLS policies, DB migrations, troubleshooting                         |

## Authentication

EMS uses [NextAuth.js v4](https://next-auth.js.org/) with email and password.
Passwords are stored as bcrypt hashes and checked on the backend. User IDs are
UUIDv5 values derived from the email address (`backend/lib/utils/id.ts`). See
[docs/architecture.md](docs/architecture.md#security) for the security model.

## Build, lint & test

```powershell
npm run lint                 # ESLint, both apps
npm test                     # frontend tests
npm run build

cd backend
npm test                     # backend tests
npm run build
npm run loadtest             # 500 pretend users, pretend database
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines on code style, naming conventions, and pull request verification.

## Environment variables

Keys go in `backend/.env` only; see [backend/.env.example](backend/.env.example).
The frontend needs none on your own computer; [.env.example](.env.example)
lists its optional settings. A test (`tests/no-secrets.test.ts`) fails if a key
ends up in the frontend.
