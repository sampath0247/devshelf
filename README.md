# DevShelf

**DevShelf** is a full-stack Micro-SaaS Mock API & Schema Generator with a Live Sandbox. Developers describe an application in plain English, generate a validated relational JSON schema using AI, materialize real isolated PostgreSQL tables, and immediately test or simulate live REST APIs.

## Problem Statement

Frontend and full-stack developers frequently need realistic, relational mock REST APIs during prototyping and QA testing—complete with persistence, foreign-key validation, network latency, and failure modes—without manually writing boilerplate schemas, migrations, and CRUD controllers.

## Main Features

- **Project Management:** PostgreSQL-backed workspaces (`projects`) with unique `projectKey` identifiers, search, card/table views, and CRUD APIs.
- **AI Schema Generator:** Natural-language to structured JSON schema generation (local Ollama + `qwen2.5:3b` for development; **Groq Free API** primary or optional **Gemini Free API** for hosted production) with strict Zod validation, PostgreSQL-backed per-user/per-IP/global quota protection, and versioned persistence (`schema_definitions`).
- **Authentication & Multi-User Isolation:** Auth.js v5 (Credentials email + password with `crypto.scrypt` + `timingSafeEqual`, JWT sessions) and strict `projects.user_id` ownership enforcement across all management routes.
- **Dynamic PostgreSQL Table Generation:** Deterministic, transaction-safe DDL engine creating project-isolated `ds_<project>_<entity>` tables, PKs, FKs, `UNIQUE`, `NOT NULL`, indexes, and `many-to-many` join tables (`generated_tables`).
- **Dynamic REST API Engine:** Automatic `GET` (paginated, sortable, filterable), `POST`, `PUT`, `PATCH`, and `DELETE` endpoints at `/api/mock/[projectId]/[entity]` backed by parameterized PostgreSQL queries.
- **Dynamic API Documentation:** Per-project endpoint reference, field tables, and request/response examples generated from live metadata (`/projects/[id]`).
- **Interactive API Playground:** Postman-style UI (`/playground`) with custom headers, query params, JSON body generator, response viewer, and browser-local project request history.
- **Visual Data Explorer:** Dynamic table browser (`/data`) with server-side pagination, sorting, exact-match filtering, schema structure inspector, and dynamic Create/Edit/Delete record forms.
- **API Behavior Simulation Engine:** Per-project server-side simulation of network latency, random HTTP errors, custom HTTP errors, and PostgreSQL-backed fixed-window rate limiting (`429` + `Retry-After`).

## Technology Stack

- **Framework:** Next.js 16 (App Router, TypeScript)
- **UI & Styling:** Tailwind CSS v4, shadcn/ui (`@base-ui/react`), Lucide React
- **Database & ORM:** PostgreSQL + Drizzle ORM (`postgres` driver)
- **Validation:** Zod
- **AI Providers:** Ollama local HTTP API (dev default), Groq Free API (production primary), optional `@google/genai` (Gemini Free API)
- **Authentication:** Auth.js v5 (`next-auth`) with JWT sessions & `crypto.scrypt` password hashing

## Architecture Overview

```text
User Prompt ─▶ AI Provider (Ollama/Gemini) ─▶ Zod Validation ─▶ schema_definitions
                                                                      │
                                                       Deterministic DDL Builder
                                                                      ▼
API Playground / Data Explorer ◀─ Simulation Pipeline ◀─ /api/mock/[projectId]/[entity] ◀─ ds_<proj>_* Tables
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for deep technical details and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for production hosting and backups.

## Project Folder Structure

```text
src/
├── app/
│   ├── api/
│   │   ├── auth/                                # Auth.js v5 + POST /api/auth/register
│   │   ├── health/                              # GET /api/health DB readiness check
│   │   ├── mock/[projectId]/[entity]/           # Public Phase 5/7 dynamic REST API engine
│   │   └── projects/                            # Authenticated project, schema, DB gen & simulation APIs
│   ├── data/                                    # Data Explorer UI (/data)
│   ├── generator/                               # AI Schema Generator UI (/generator)
│   ├── login/                                   # Sign-in page (/login)
│   ├── playground/                              # Interactive API Playground UI (/playground)
│   ├── projects/                                # Projects list & /projects/[id] Docs + Simulation
│   ├── register/                                # Registration page (/register)
│   └── settings/                                # Workspace settings UI (/settings)
├── components/
│   ├── data-explorer/                           # Dynamic record form modal
│   ├── layout/                                  # AppShell, dark Sidebar, Header, PageHeading
│   ├── playground/                              # RequestHistoryPanel
│   ├── shared/                                  # Project cards, dialogs, ApiDocsViewer, SimulationSettingsPanel
│   └── ui/                                      # shadcn/ui primitives
├── db/
│   ├── index.ts                                 # Lazy PostgreSQL + Drizzle client
│   └── schema/                                  # users, projects, schema_definitions, generated_tables, simulation
└── lib/
    ├── ai/                                      # Provider-independent AI layer (Ollama, Groq, Gemini) & usage limits
    ├── api/                                     # Project, schema, DB-gen, simulation services & error mapping
    ├── auth/                                    # Auth.js v5 config, scrypt hashing, requireAuthUser, rate limits
    ├── db-gen/                                  # Safe identifier quoting & deterministic DDL builder
    ├── mock-api/                                # Entity resolver, Zod validators, CRUD service, simulation pipeline
    ├── validation/                              # Shared Zod schemas (env, auth, projects, schemas, simulation)
    └── logger.ts                                # Redacting structured server logger
```

## Prerequisites

- **Node.js:** 20+ (tested on Node.js 24)
- **PostgreSQL:** 15+ (tested on PostgreSQL 19)
- **Ollama:** Required for local AI schema generation (<https://ollama.com/download>)

## Windows Setup Instructions

### 1. Install Dependencies

```powershell
npm.cmd install
```

### 2. PostgreSQL Setup

1. Ensure PostgreSQL is running (for example service `postgresql-x64-19`).
2. Create the `devshelf` database if it does not exist:
   ```powershell
   & "C:\Program Files\PostgreSQL\19\bin\psql.exe" -U postgres -c "CREATE DATABASE devshelf;"
   ```

### 3. Ollama Installation & Model Setup

1. Install Ollama from <https://ollama.com/download>.
2. Start the Ollama service (`ollama serve`, runs on `http://localhost:11434`).
3. Pull a JSON-capable model:
   ```powershell
   ollama pull qwen2.5:3b
   ```

### 4. Environment Configuration

Copy `.env.example` to `.env` and set your PostgreSQL password and `AUTH_SECRET` (never commit `.env`):

```env
DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/devshelf"
AUTH_SECRET="replace-with-32-plus-byte-random-secret"
# Required in production HTTPS deployments:
# AUTH_URL="https://your-domain.example"

# Local development (Ollama)
AI_PROVIDER="ollama"
OLLAMA_BASE_URL="http://localhost:11434"
OLLAMA_MODEL="qwen2.5:3b"

# Hosted production (Groq Free API; server-side only, shared across all users)
# AI_PROVIDER="groq"
# GROQ_API_KEY="your-free-groq-api-key"
# GROQ_MODEL="openai/gpt-oss-20b"

# Shared Free AI Quota Protection (PostgreSQL-backed)
AI_USER_RPM="5"
AI_USER_RPD="25"
AI_IP_RPM="10"
AI_GLOBAL_RPM="8"
AI_GLOBAL_RPD="80"

NEXT_PUBLIC_APP_URL="http://localhost:3000"
```

### 5. Database Migrations

```powershell
npm.cmd run db:migrate
```

### 6. Start Development Server

```powershell
npm.cmd run dev
```

Open <http://localhost:3000>.

## Testing Instructions

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
```

You can verify server and PostgreSQL health at `GET http://localhost:3000/api/health`.

## API Endpoint Examples

```bash
# List records (paginated, sorted, filtered)
curl "http://localhost:3000/api/mock/<projectId>/customers?limit=10&offset=0&sortBy=name&sortOrder=asc"

# Create a record
curl -X POST "http://localhost:3000/api/mock/<projectId>/customers" \
  -H "Content-Type: application/json" \
  -d '{"name":"Alice","email":"alice@example.com"}'

# Partially update a record
curl -X PATCH "http://localhost:3000/api/mock/<projectId>/customers/<recordId>" \
  -H "Content-Type: application/json" \
  -d '{"name":"Alice Updated"}'

# Delete a record
curl -X DELETE "http://localhost:3000/api/mock/<projectId>/customers/<recordId>"
```

## Simulation Configuration

Open any project (`/projects/<projectId>`) → **Behavior Simulation** tab to configure:
- **Network Latency:** Enable/disable, min/max delay (`0–10,000 ms`).
- **Random Errors:** Enable/disable, probability (`0–100%`), status (`400, 401, 403, 404, 429, 500, 502, 503, 504`).
- **Custom Errors:** Enable/disable, status code, custom message (takes precedence over random errors).
- **Rate Limiting:** Enable/disable, max requests (`1–10,000`), time window (`1–3,600s`). Returns HTTP `429` with `Retry-After` and `X-RateLimit-*` headers.

## Deployment Architecture

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) and [.env.production.example](.env.production.example).

## Known Limitations

- **Shared Free AI Quota:** Hosted deployments using Groq Free API (or Gemini Free API) share the DevShelf owner's free-tier quota across all users; when per-user (`5`/min, `25`/day), per-IP, global, or upstream free-tier limits are reached, generation stops with HTTP `429` until the window resets.
- **Non-Destructive Schema Evolution:** Modifying a schema after tables are generated returns a `409` diff notice rather than running destructive `ALTER TABLE` / `DROP` migrations automatically.
- **Exact-Match Filtering Only:** Collection `GET` filtering supports exact equality (`?column=value`) rather than range/substring operators.
- **Fixed-Window Rate Limiter:** Rate limiting uses PostgreSQL fixed-window counters (`rate_limit_windows` for mock APIs, `auth_rate_limits` for auth & AI quotas).
- **Browser-Local Request History:** Playground history is stored per project in browser `localStorage`.

## Future Improvements

- Add non-destructive `ALTER TABLE ADD COLUMN` migration support.
- Add range/search query operators and OpenAPI 3.1 JSON export.
- Persist workspace preferences on `/settings` in PostgreSQL.
