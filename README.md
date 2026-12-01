# CampusConnect

An AI-powered campus community platform for AUB. CMPS 271 team project.

One deployable Next.js app, organised as a modular monolith.

| Folder | Holds |
| --- | --- |
| `frontend/` | the Next.js app — pages, modules, and all server-side code |
| `supabase/` | database config, migrations and SQL tests |
| `backend/` | reserved; App Router server code lives in `frontend/` for now |

**Run npm commands from `frontend/`.** The Supabase CLI works from there too —
it searches upward and finds `supabase/` at the repository root.

Stack: Next.js 16 (App Router) · React 19 · TypeScript · Tailwind 4 ·
Supabase (Postgres + Auth).

## Getting started

### 1. Prerequisites

- **Node.js 22 or newer** (`node --version`)
- **Docker Desktop, running.** The local Supabase stack runs in Docker; if
  Docker is not up, `supabase start` fails.

### 2. Install

```bash
cd frontend
npm install
```

### 3. Point the Supabase CLI at your local URLs

From the repository root:

```bash
cp supabase/.env.example supabase/.env
```

`supabase/config.toml` reads its auth URLs from here through `env(...)`, so the
same file can configure both local and the hosted project. Do this **before**
starting Supabase — the CLI reads it at start-up.

This file is for the CLI only. The app's own variables go in `frontend/.env.local`
(step 5).

### 4. Start Supabase locally

```bash
npx supabase start
```

First run downloads the Docker images and takes a few minutes. It prints the
local URLs and keys; `npx supabase status` reprints them any time.

| Service | URL |
| --- | --- |
| API | http://127.0.0.1:54321 |
| Studio (database UI) | http://127.0.0.1:54323 |
| **Mailpit (auth emails land here)** | http://127.0.0.1:54324 |

No auth email ever leaves your machine in local development — confirmation and
password-reset links all arrive in Mailpit.

### 5. Configure the app environment

```bash
cp .env.example .env.local
```

Fill `.env.local` from `npx supabase status`: `NEXT_PUBLIC_SUPABASE_URL` is the
API URL, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` is `PUBLISHABLE_KEY`, and
`SUPABASE_SECRET_KEY` is `SECRET_KEY`. Legacy `ANON_KEY` / `SERVICE_ROLE_KEY`
JWTs work too.

`.env.local` is never committed. `.env.example` holds placeholders only — keep
real keys out of it.

### 6. Create the test student

```bash
npm run seed:test-user
```

Creates a confirmed account from `TEST_USER_EMAIL` / `TEST_USER_PASSWORD`. Safe
to re-run: it resets the password and confirmation instead of failing. It
refuses to run against anything but a local Supabase.

### 7. Run the app

```bash
npm run dev
```

- http://localhost:3000 — landing page
- http://localhost:3000/register — sign up
- http://localhost:3000/verify-email — enter the verification code
- http://localhost:3000/login — log in
- http://localhost:3000/forgot-password — reset a forgotten password
- http://localhost:3000/profile — your profile (sign-in required)
- http://localhost:3000/profile/<id> — another student's profile, read-only
- http://localhost:3000/messages — your conversations; `/messages/<id>` opens one
- http://localhost:3000/notifications — your notifications (the bell opens them on wider screens)
- http://localhost:3000/skillswap — the SkillSwap board; `/skillswap/new` offers a swap
- http://localhost:3000/home — protected placeholder home
- http://localhost:3000/setup — Supabase connection checker

### Signing up

Verification is by **8-digit code**, not a confirmation link. Sign up at
`/register`, open the email in Mailpit, then enter the code at `/verify-email`
(the address is carried across for you). **Resend code** starts a 60-second
countdown. Only then can the account log in.

`supabase/config.toml` points the confirm-signup email at
`supabase/templates/confirmation.html`, the same template saved on the hosted
project, so local and hosted send the same thing.

### Resetting a password

Password recovery is also by **8-digit code** (SCRUM-26). From **Forgot
password?** on `/login` (or **Reset your password** on the landing page), a
student enters their email, receives a code, and sets a new password on
`/forgot-password`. Every existing session for that account is then signed out.

- The API is `POST /api/auth/forgot-password` and `POST /api/auth/reset-password`
  (`frontend/app/api/auth/`, logic in `frontend/lib/auth/password-reset.ts`).
- Responses never reveal whether an email is registered.
- The new password is checked against `modules/auth/password.ts`, the same
  policy as sign-up.
- `supabase/config.toml` points the reset email at
  `supabase/templates/recovery.html`. The hosted project's **Authentication →
  Emails → Reset Password** template must also contain `{{ .Token }}`. It does
  now; without it Supabase sends a link instead of a code.

### Everyday commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run lint` | ESLint (including the import rules), then the structure check |
| `npm run typecheck` | `next typegen` then `tsc --noEmit` |
| `npm test` | Everything: unit tests then database tests |
| `npm run test:unit` | Unit tests only (Vitest), including the password-reset API tests in `tests/api/` |
| `npm run test:watch` | Unit tests in watch mode |
| `npm run test:db` | SQL/migration tests in `tests/db/` (pglite, no Docker needed) |
| `npm run test:e2e` | Browser tests (Playwright); not part of `npm test` |
| `npm run test:smoke` | Smoke test of the live site; see [Deploying](#deploying) |
| `npm run build` | Production build |
| `npm run seed:test-user` | Create/reset the local test student |
| `npm run seed:demo` | Create/reset the demo accounts and sample posts on local Supabase |
| `npm run seed:demo:hosted` | The same on the hosted project, after you type its ref |
| `npx supabase start` / `stop` | Local Supabase stack |
| `npx supabase status` | Local URLs and keys |

Run lint, typecheck, tests and build before pushing.

The browser tests use mocked Auth responses and a separate local server with
test-only connection values; they send no email and create no accounts. Install
the browser once, then run them:

```bash
npx playwright install chromium
npm run test:e2e
```

If Google Chrome is already installed,
`PLAYWRIGHT_CHANNEL=chrome npm run test:e2e` uses that instead.

Unverified login attempts now go directly to `/verify-email` with the university
email prefilled. Incorrect credentials stay on `/login`. The redirect does not
send another email automatically; students can use **Resend code** on the
verification page. Protected pages check the current confirmation state with
Supabase Auth before granting access.

`.github/workflows/frontend-tests.yml` runs lint, type checks, unit/database
tests, a production build, and Playwright browser tests on every push and pull
request. It uses local test fixtures and synthetic keys; GitHub Supabase secrets
are not required. The workflow becomes available after you push this file.
See [TESTING.md](TESTING.md) for coverage and remaining work.

## Project structure

```
frontend/
  app/                routes only; pages stay thin
    (protected)/      route group gated by requireUser(), with the student header
    admin/, moderation/, clubs/   pages that check roles or access themselves
    api/              route handlers
  modules/<name>/     feature modules
    index.ts          the public API: import "@/modules/<name>"
    client.ts         client-safe second entry, where a module has one
    components/       the module's components (some older modules keep them at the root)
    *.test.ts         unit tests (Vitest), next to the code they test
  lib/
    headers.ts        request headers the proxy adds
    campus-time.ts    Beirut dates and times for messages and notifications
    supabase/         client.ts, server.ts, proxy.ts, config.ts
    auth/             password-reset logic behind /api/auth/*
  components/         landing-page sections and shared shells (AppShell, AdminPageShell, SkipLink)
  scripts/            maintenance scripts, and check-structure.mjs (run by npm run lint)
  tests/
    db/               database and Node tests (node:test on PGlite with the real migrations): npm run test:db
    api/              API route tests (Vitest)
    e2e/              Playwright journeys and the mocked Supabase they run against
    a11y/             axe and keyboard scans: npm run test:a11y
    smoke/            live-site smoke test: npm run test:smoke
    performance/      benchmarks and live cache checks
    support/          shared test helpers
    regression/, security/   test plans and recorded results
  instrumentation.ts  server start-up and error capture (onRequestError)
  proxy.ts            app proxy; refreshes the session per request
supabase/
  config.toml         local stack and auth settings
  .env.example        values config.toml reads through env(...)
  migrations/         every schema change, in order
  tests/              SQL checks you can paste into the SQL Editor
  README.md           SCRUM-82 university-domain hook: how to activate it
```

### Import rules

- **Import a module through its public API: `@/modules/auth`, never
  `@/modules/auth/session`.** Each module's `index.ts` is the contract; the
  files behind it are free to move.
- Routes in `app/` stay thin. A page composes; the logic lives in a module.
- Server-only files start with `import "server-only"` so they fail the build
  instead of leaking into a client bundle.
- A Client Component must not import a module barrel that re-exports
  server-only code. Inside a module, client files import their siblings
  directly.
- **Second entries.** Where a Client Component needs part of a module whose
  barrel is server-only, that part is exported from **`@/modules/<name>/client`**
  too: `auth/client`, `courses/client`, `logging/client`, `messaging/client`,
  `moderation/client`, `planner/client`, `posts/client` and `skillswap/client`. They are public entries, not reaches into private files, and
  server code may use them as well. `comments` and `saved` export only server
  actions, so their main barrels are client-safe.
- CSS modules (`@/modules/<name>/<file>.module.css`) may be imported directly.
- Tests may import a module's internals to test them.
- One exception in app code: `instrumentation.ts` imports
  `@/modules/performance/register-course-tracing` dynamically, so start-up and
  the Edge bundle load only the tracing setup.
- **Enforced.** `npm run lint` fails on any other `@/modules/<name>/<file>`
  import, and on a `*.test.mjs` left at the `tests/` root, where
  `npm run test:db` would silently skip it.

#### Updating a branch across the SCRUM-238 move

Older branches still import module files directly and may add database tests
under `tests/`. To bring one up to date:

1. `git fetch origin && git merge origin/main`. If an import line conflicts,
   keep your code and main's import path.
2. From `frontend/`, run **`npm run lint`**. It lists every deep import left
   in your files, with the entry to use instead, and any test at the
   `tests/` root.
3. Move a database test you added with `git mv tests/<name>.test.mjs tests/db/`
   and add one `../` to its relative paths (`../../supabase/migrations/`
   becomes `../../../supabase/migrations/`).

### Logging

Every entry lands in `public.app_logs`, which has RLS on and no policies, so
only server code holding the secret key can read or write it. Rows older than
14 days are removed nightly by a `pg_cron` job.

```ts
import { log } from "@/modules/logging";          // server
log.info("auth.login.success", { email }, { userId });

import { logClient } from "@/modules/logging/client"; // browser -> POST /api/log
```

Context is redacted before it is stored — on the client, and again on the
server for anything the browser sends. Passwords, tokens, cookies, secrets and
message bodies are dropped, emails are masked, and long strings truncated.
Never defeat that by pasting a secret into an event name or message.

Unexpected browser errors and unhandled promise rejections are captured before
hydration, while Next.js `onRequestError` records unexpected server failures.
Administrators can triage grouped, redacted entries at `/admin/errors`; the page
shows 24-hour, 7-day, and 14-day windows and never queries logs from the browser.

Optional Sentry monitoring adds grouped errors with readable stack traces,
sampled server spans and email alerts, alongside these logs rather than in
place of them. It is off unless `NEXT_PUBLIC_SENTRY_DSN` is set. A Sentry uptime
monitor checks `/api/health` on production every minute. Variables, privacy
controls, alerts, the uptime monitor, triage and how to turn it off are in
[docs/SENTRY.md](docs/SENTRY.md).

### Supabase clients

Pick by where the code runs:

| File | Use from |
| --- | --- |
| `lib/supabase/client.ts` | Client Components (browser) |
| `lib/supabase/server.ts` | Server Components, Server Actions, Route Handlers |
| `lib/supabase/proxy.ts` | the root `proxy.ts` only |

Create a new server client per request; never share one. Identify the user with
`supabase.auth.getClaims()` or `getUser()` — never `getSession()`, which trusts
the cookie without verifying it.

### Database changes

Every schema change is a SQL migration in `supabase/migrations/`:

```bash
npx supabase migration new <name>   # then edit the generated file
npx supabase db reset               # replay all migrations locally
```

Never edit the local database by hand without a migration, or teammates cannot
reproduce it.

### Course catalogue (SCRUM-166)

The course schema and CSV importer are ready for local use. Follow
[the catalogue guide](supabase/COURSES.md) to apply the migration, validate a CSV
offline, and import it into local or hosted Supabase. From `frontend/`, run
`npm run import:courses -- /path/to/catalogue.csv --dry-run` to validate without
credentials or writes. The bundled example is synthetic, not an official AUB
catalogue.

### Roles and permissions (SCRUM-16)

Roles live in `user_roles`, with helpers in `frontend/lib/auth/`. If that
migration has not been applied, the profile still loads and role-protected
features stay unavailable; apply it with
[the roles setup instructions](supabase/README.md).

### University-domain restriction (SCRUM-82)

Sign-up is limited to `@mail.aub.edu` by a Before User Created hook. The
migration creates `public.hook_restrict_university_email`; activating it as the
hook is a separate step, covered in [supabase/README.md](supabase/README.md).

It is enabled on the hosted project. **It is not yet wired up locally** —
`config.toml` does not declare `[auth.hook.before_user_created]`, so the
function exists locally but does not run. Until it does, local sign-up is
restricted only by the app's own validation, and local and hosted behave
differently.

## API tests (SCRUM-22)

- **Automated:** `npm run test:unit` runs `frontend/tests/api/`. These tests
  call the route handlers with Supabase mocked, so they need no keys and send
  no email.
- **Manual:** [`api-tests/`](api-tests/README.md) has a Postman collection
  with 20 cases and the expected result of each. Point its `baseUrl` at a local
  or deployed app.

## Deployment (SCRUM-115)

- **Vercel:** import the repo, set **Root Directory** to `frontend`, and add
  the `NEXT_PUBLIC_*` and `SUPABASE_SECRET_KEY` variables from
  `frontend/.env.example`.
- **AWS Amplify:** [`amplify.yml`](amplify.yml) builds `frontend/` and runs the
  tests first. Set the same environment variables in the console.

Then add the deployed URL under Supabase **Authentication → URL Configuration**.

## Deploying

Since Sprint 2 the live site runs on **Vercel** against the hosted Supabase
project (Sprint 1's Amplify setup above is kept for reference).

- **Vercel deploys `main` automatically.** Project settings: Root Directory
  `frontend`, Production Branch `main`, Node.js 22. Other branches and pull
  requests get preview deployments.
- **Environment variables** (Production and Preview): `NEXT_PUBLIC_SUPABASE_URL`,
  `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` (server-only,
  never `NEXT_PUBLIC_`), `NEXT_PUBLIC_SITE_URL` and
  `NEXT_PUBLIC_ALLOWED_EMAIL_DOMAINS=mail.aub.edu`. Values come from the
  Supabase dashboard; they are never committed.
- **Region:** the server code runs in Tokyo (`hnd1`, set in
  `frontend/vercel.json`), next to the Supabase project (`ap-northeast-1`).
  A signed-in page makes several database calls in a row; from Vercel's
  default Washington region each one crossed the Pacific, and pages took
  1.5–3 s. If either side ever moves, move the other with it.
- **Check a deployment:** each server start writes an `app.start` row to
  `app_logs` with the deployed commit, and an `app.start.missing_env` error
  naming any variable that is missing.

### Release rule

**Push a pull request's migrations to the hosted project before merging it.**
Our migrations are additive, so the code already on `main` keeps working
against the new schema, and the new code never deploys without its tables.

```bash
cd frontend
npx supabase migration list --linked     # what hosted is missing
npx supabase db push --linked --dry-run  # exactly what would run
npx supabase db push --linked
```

`db push` applies migrations in timestamp order and refuses one that is older
than a migration already on hosted. That happens when a branch was opened
before another one was pushed. Prefer renaming the late migration to a new
timestamp before it merges; `npx supabase db push --include-all` pushes it
anyway, but check with the team first, since it runs out of order.

### Demo accounts and smoke test

- `npm run seed:demo` creates or resets a demo student, moderator and
  administrator with profiles and sample posts, on local Supabase.
  `npm run seed:demo:hosted` seeds the hosted project instead: it reads `HOSTED_SUPABASE_URL`,
  `HOSTED_SUPABASE_SECRET_KEY` and the `DEMO_*` accounts from
  `.env.hosted.local` (never committed), prints the project ref and waits for
  you to type it. Re-running it creates no duplicates.
- `npm run test:smoke` runs `tests/smoke/` against `SMOKE_BASE_URL` with the
  demo accounts: landing page, log in, feed, create and delete a post, log out,
  and `/admin` as the administrator. It is not part of CI.

## AI assistance

Parts of this project were written with Claude Code, as declared per the course
requirement.
