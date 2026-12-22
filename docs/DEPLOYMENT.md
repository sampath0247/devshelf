# DevShelf Deployment, Production & Backup Guide

## 1. Recommended Free Hosting Architecture

| Layer | Recommended Free Service | Free-Tier Limits & Notes |
| --- | --- | --- |
| **Next.js App** | **Vercel Hobby** (personal/portfolio) or **Cloudflare Workers + OpenNext** (if commercial) | Vercel Hobby: 1M requests/mo, 100 GB bandwidth, 4h Active CPU/mo, native Next.js 16 support, **non-commercial only**. Cloudflare Workers Free: 100k req/day, commercial allowed, **10 ms CPU cap per request**. |
| **PostgreSQL** | **Neon Free Tier** (primary) or **Supabase Free Tier** | Neon Free: **1 GB storage**, 100 CU-hours/mo, scales to zero after 5 min inactivity, no credit card. Supabase Free: **500 MB**, 2 active projects, pauses after 7 days inactivity. |
| **AI Inference** | **Groq Free API** (`AI_PROVIDER="groq"`) or **Gemini Free API** (`AI_PROVIDER="gemini"`) | Server-side owner key shared across users; protected by PostgreSQL per-user/per-IP/global quotas. Non-AI features work even when hosted AI keys are omitted. |
| **Health Check** | `GET /api/health` | Returns `200 { status: "ok", database: "connected" }` or `503 { status: "degraded" }`. |

## 2. Step-by-Step Windows Production Setup (Zero-Cost)

### Step A: Create a Separate Production PostgreSQL Database (Neon)
1. Create a free account at <https://neon.tech> (no credit card required) and create a project (e.g. `devshelf-prod`).
2. Copy the **pooled** or **direct** connection string with `?sslmode=require` (never reuse your local PostgreSQL credentials or copy local personal data).
3. From Windows PowerShell in your DevShelf folder, run Drizzle migrations against the **production** `DATABASE_URL` (one-time per release):
   ```powershell
   $env:DATABASE_URL="postgresql://USER:PASSWORD@HOST/neondb?sslmode=require"
   $env:DATABASE_SSL="require"
   npm.cmd run db:migrate
   Remove-Item Env:DATABASE_URL
   Remove-Item Env:DATABASE_SSL
   ```

### Step B: Deploy Next.js to Vercel Hobby (Free)
1. Push your repository to GitHub (verify `.env` is **not** committed via `git status`).
2. Create a free Vercel Hobby account at <https://vercel.com> and import the GitHub repository.
3. Generate a 32+ byte `AUTH_SECRET` in Windows PowerShell:
   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
   ```
4. Add environment variables in Vercel (**Project Settings → Environment Variables**), using `.env.production.example` as your checklist:
   - `DATABASE_URL` (your Neon production connection string with `?sslmode=require`)
   - `DATABASE_SSL` = `require`
   - `AUTH_SECRET` (the generated random string)
   - `AUTH_URL` = `https://<your-app>.vercel.app` *(required in production for `Secure=true` cookies)*
   - `NEXT_PUBLIC_APP_URL` = `https://<your-app>.vercel.app`
   - `AI_PROVIDER` = `groq`
   - `GROQ_MODEL` = `openai/gpt-oss-20b`
   - `AI_USER_RPM` = `5`, `AI_USER_RPD` = `25`, `AI_IP_RPM` = `10`, `AI_GLOBAL_RPM` = `8`, `AI_GLOBAL_RPD` = `80`
   - *(Optional later)* `GROQ_API_KEY` when you are ready to enable hosted AI schema generation.
5. Deploy, then verify `GET https://<your-app>.vercel.app/api/health` returns `200 { "status": "ok", "database": "connected" }`.

## 3. Logging, Monitoring & Rollback

- **Structured Logs:** `src/lib/logger.ts` emits JSON logs with automatic key/secret redaction (`authorization`, `cookie`, `password`, `token`, `apiKey`). Inspect runtime logs in Vercel → **Logs**.
- **Uptime Check:** Poll `GET /api/health` (e.g., free UptimeRobot check every 5–10 minutes) to detect DB outages and keep endpoints warm if desired.
- **Instant Rollback:** In Vercel → **Deployments**, click **Rollback / Promote to Production** on any previous healthy deployment. Note: always keep Drizzle migrations backward-compatible before rolling back app code.

## 4. Database Backup & Recovery

Back up both DevShelf metadata (`users`, `projects`, `schema_definitions`, `generated_tables`, `simulation_configs`, `auth_rate_limits`, `rate_limit_windows`) and all dynamically generated `ds_*` tables:
```powershell
pg_dump "$env:PROD_DATABASE_URL" --format=custom --no-owner --no-acl -f devshelf_prod_backup.dump
```
Restore into a clean target database:
```powershell
pg_restore --dbname="$env:TARGET_DATABASE_URL" --no-owner --no-acl --clean --if-exists devshelf_prod_backup.dump
```
- Never run `drizzle-kit push` in production; always use reviewed SQL migrations via `npm.cmd run db:migrate`.
- Dynamically generated `ds_*` user tables are never touched by DevShelf's own `drizzle/` migrations.
