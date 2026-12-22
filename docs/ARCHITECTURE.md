# DevShelf Developer Architecture Guide

This document explains how DevShelf's core subsystems work end-to-end and how to extend them safely.

## 1. AI Schema Generation (`src/lib/ai/` & `src/lib/validation/schema-definition.ts`)

1. The authenticated user submits a natural-language prompt (`10–2000` characters) to `POST /api/projects/[id]/generate-schema`.
2. `requireAuthUser()` and `getProjectByIdForUser()` verify authentication and project ownership.
3. `checkAiUsageLimits(user.id, clientIp)` (`src/lib/ai/rate-limit.ts`) enforces PostgreSQL-backed per-user (`AI_USER_RPM`, `AI_USER_RPD`), per-IP (`AI_IP_RPM`), global (`AI_GLOBAL_RPM`, `AI_GLOBAL_RPD`), and upstream cooldown (`ai:provider:cooldown`) limits before calling any provider.
4. `getAiProvider()` (`src/lib/ai/provider-registry.ts`) selects the configured server-side provider (`ollama` for local dev, `groq` for free hosted production, or optional `gemini`). No automatic cross-provider fallback is performed, preventing unexpected quota consumption.
5. `generateSchemaFromPrompt()` sends a strict system instruction requesting **only** structured JSON (never executable SQL or JS/TS). If an upstream provider returns `429`/quota exhaustion, `recordProviderQuotaExhausted()` pauses upstream calls and returns HTTP `429`.
6. `parseAndValidateAiSchemaOutput()` strips optional markdown fences, parses JSON safely, and validates the object against `generatedSchemaSpecSchema` (Zod):
   - Enforces lowercase `snake_case` identifiers (`^[a-z][a-z0-9_]{0,62}$`).
   - Enforces the 10 supported data types.
   - Detects duplicate entity names, duplicate field names, missing primary keys, and broken foreign-key or relationship references.
7. Validated specs are persisted in `schema_definitions` (`src/lib/api/schemas-service.ts`) with monotonically increasing `version` numbers per project.

## 2. Deterministic PostgreSQL Table Generation (`src/lib/db-gen/` & `src/lib/api/database-gen-service.ts`)

1. `POST /api/projects/[id]/schemas/[schemaId]/generate-database` loads the saved schema scoped to `projectId` and re-validates it with `generatedSchemaSpecSchema`.
2. If `generated_tables` already has tables for this `schemaDefinitionId` or an older version, generation is blocked with `409 Conflict` (plus a structured entity diff) to prevent destructive overwrites of existing user data.
3. `buildDatabaseGenerationPlan()` (`src/lib/db-gen/ddl-builder.ts`):
   - Topologically sorts entities so parent tables are created before child tables, rejecting circular FK dependencies (`422`).
   - Maps logical types to PostgreSQL types and allows only safe literal defaults (`gen_random_uuid()`, `NOW()`, booleans, finite numbers, escaped strings).
   - Generates `one-to-one` unique FKs, `one-to-many` FKs + btree indexes, and `many-to-many` join tables (`ds_<project12>_<src>_<tgt>`).
4. All `CREATE TABLE`, `CREATE INDEX`, and `generated_tables` metadata inserts execute inside a single `db.transaction(...)` so partial failures roll back atomically.

## 3. Dynamic REST API Resolution (`src/lib/mock-api/resolver.ts` & `crud-service.ts`)

1. Requests to `/api/mock/[projectId]/[entity]` and `/api/mock/[projectId]/[entity]/[recordId]` call `resolveMockEntity(projectId, entity)`.
2. `resolveMockEntity` validates `projectId` (UUID), confirms the project exists in `projects`, normalizes `entity`, and queries `generated_tables` scoped strictly by `(projectId, entityName)`.
3. It verifies the resolved `tableName` starts with `ds_<first_12_hex_of_project_uuid>_` and exists in `information_schema.tables`. Internal DevShelf tables (`projects`, `schema_definitions`, `generated_tables`, `simulation_configs`, `rate_limit_windows`, `__drizzle_migrations`) are never exposed.
4. `crud-service.ts` builds queries using `quoteIdent()` on trusted Phase 4 metadata column names and binds all user values as `$1, $2, ...` positional parameters via `getPgClient().unsafe()`.

## 4. Project Isolation

- Every generated table name is prefixed with `ds_<first_12_hex_chars_of_project_uuid>_<entity>`.
- All metadata queries (`schemas-service.ts`, `database-gen-service.ts`, `resolver.ts`, `simulation-service.ts`) filter by `projectId`.
- Deleting a project (`DELETE /api/projects/[id]`) drops its `ds_<project12>_*` tables inside a transaction alongside cascading metadata rows.

## 5. API Playground (`src/app/playground/page.tsx`)

- Fetches projects, generated entities (`GET /api/projects/[id]/database`), and simulation settings (`GET /api/projects/[id]/simulation`).
- Executes real `fetch()` calls to `/api/mock/[projectId]/[entity]` with custom headers, query parameters (`limit`, `offset`, `sortBy`, `sortOrder`, exact-match filters), and validated JSON bodies.
- Stores up to 25 recent requests per project in browser `localStorage`, stripping sensitive headers (`authorization`, `cookie`, `x-api-key`, `x-devshelf-key`, `x-auth-token`).

## 6. Data Explorer (`src/app/data/page.tsx` & `src/components/data-explorer/dynamic-record-form.tsx`)

- Lists records via `GET /api/mock/[projectId]/[entity]` with server-side pagination, column sorting, and exact-match filtering.
- `DynamicRecordFormDialog` renders inputs dynamically from `structureJson.columns`, coerces values via `coerceFormValuesToPayload()`, locks primary keys on Edit, submits via `POST` / `PATCH`, and requires confirmation before `DELETE`.

## 7. Simulation Middleware (`src/lib/mock-api/simulation-pipeline.ts`)

`runWithSimulation()` wraps Phase 5 CRUD handlers in a predictable order:
1. Project & entity resolution + request validation happen **first** (invalid requests return `400`/`422` immediately without consuming rate limits or artificial delay).
2. **Rate limiting:** Atomic PostgreSQL fixed-window upsert on `rate_limit_windows` (`1 row per project`). Exceeding the limit returns `429` with `Retry-After` and `X-RateLimit-*` headers.
3. **Custom Error (precedence) / Random Error:** Returns the configured or probabilistic HTTP error (`simulated: true`) without touching entity tables.
4. **Latency:** Non-blocking `setTimeout` Promise delay within `[latencyMinMs, latencyMaxMs]`.
5. **Real CRUD:** Executes the PostgreSQL operation and attaches `X-RateLimit-*` / `X-DevShelf-*` headers.

## 8. Adding New Supported Data Types Safely

To add a new logical data type (e.g. `bigint`):
1. Add it to `SUPPORTED_DATA_TYPES` in `src/lib/validation/schema-definition.ts`.
2. Add its PostgreSQL mapping and safe default handling in `mapToPostgresType()` and `formatSafeDefault()` in `src/lib/db-gen/ddl-builder.ts`.
3. Add runtime payload & query filter validation in `buildColumnValueSchema()` and `coerceQueryFilterValue()` in `src/lib/mock-api/validation.ts`.
4. Add UI form coercion & sample value generation in `src/lib/mock-api/client-helpers.ts` and `src/components/data-explorer/dynamic-record-form.tsx`.
