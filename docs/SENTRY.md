# Sentry error and performance monitoring

Sentry (SCRUM-317) adds grouped errors with readable stack traces, release and environment tags, sampled server performance spans and email alerts. It sits beside the existing tools and replaces none of them: `public.app_logs` with `/admin/errors`, `/admin/performance` and `/admin/availability` stay the complete record. The uptime target and alert policy are in [SPRINT5_UPTIME_SLO_RUNBOOK.md](SPRINT5_UPTIME_SLO_RUNBOOK.md); the uptime check itself is the Sentry uptime monitor below.

Sentry is off unless configured. Without `NEXT_PUBLIC_SENTRY_DSN`, local runs, CI and tests behave exactly as before and the build contains no Sentry code.

Code: `frontend/modules/sentry/`, `frontend/sentry.server.config.ts`, `frontend/sentry.edge.config.ts`, `frontend/instrumentation.ts`, `frontend/instrumentation-client.ts` and `frontend/next.config.ts`.

## What is sent

| Source | How | Notes |
|---|---|---|
| Unexpected server errors (Node and Edge) | `onRequestError` in `instrumentation.ts` | Tagged with route, route type and digest. The Sentry event id is stored as `sentry_event_id` in the matching `app_logs` row. |
| React error boundaries | `app/error.tsx`, `app/global-error.tsx` | Reported to Sentry and to our own log, with the digest and Sentry event id. |
| Browser errors and unhandled rejections | Browser SDK, loaded after hydration | Errors only: no browser tracing, Replay or profiling. |
| Performance spans (server only) | `withSentrySpan` | `courses.catalogue`, `campus-assistant.answer`, `planner.plan_page`. |

- **Environment** is `VERCEL_ENV`: `production`, `preview` or `development`.
- **Release** is the commit SHA, the same one our logs use.
- **User** is the account id only.

Server events and spans are sent before Vercel freezes the function: `onRequestError` waits up to 2 seconds alongside its own log write, and spans are sent from `after()` without delaying the response. Sentry's own OpenTelemetry set-up is off, so the existing `@vercel/otel` course tracing is unchanged.

## Privacy controls

1. **The SDK collects nothing personal.** `dataCollection` turns off user info, cookies, headers, request bodies, query strings, stack-frame variables, database query data, GraphQL, AI and MCP inputs/outputs, and queues (`modules/sentry/options.ts`).
2. **Every event, breadcrumb and span is scrubbed before it leaves**, by `beforeSend`, `beforeBreadcrumb` and `beforeSendSpan` (`modules/sentry/scrub.ts`). The scrubber applies the `app_logs` redaction rules and also drops:
   - JWTs, Supabase auth cookies and `Bearer` tokens;
   - secret `key=value` pairs;
   - query strings, including bare `?q=…` values;
   - plain and URL-encoded emails, which are masked;
   - request data, down to method and path;
   - console arguments;
   - text longer than 300 characters, which is truncated.
3. **Sentry's server-side data scrubbing stays on** (Project → Settings → Security & Privacy → Data Scrubber and Use Default Scrubbers). It shows as `[Filtered]` and is a second layer.
4. **Not enabled:** Session Replay, profiling, browser tracing, Sentry Logs, and the `/sentry-tunnel` route.
5. **Location:** Sentry derives a coarse location from the sending connection. That's Vercel's region (Tokyo) for server events and a country for browser events; no IP address is stored.
6. **Data region:** the organization is in Sentry's US region (`ingest.us.sentry.io`), while Supabase is in Tokyo.

Never put a secret or student-typed text into an error message, tag or span name; the scrubber is a safety net, not permission.

## Configuration

Set on Vercel for Preview and Production. Leave them blank in `.env.local`. Placeholders are in `frontend/.env.example`.

| Variable | Secret | Used | Purpose |
|---|---|---|---|
| `NEXT_PUBLIC_SENTRY_DSN` | No (public by design) | Build and runtime | Turns Sentry on. Blank means off. |
| `SENTRY_ENABLED` | No | Build and runtime | `false` turns Sentry off without removing the DSN; redeploy. |
| `SENTRY_TRACES_SAMPLE_RATE` | No | Runtime | Server span sampling, 0 to 1. Defaults: 0.1 on preview, 0.02 on production, 0 in development. |
| `SENTRY_TEST_ENABLED` | No | Runtime | `true` allows the admin test triggers on production. They are always available on preview. |
| `SENTRY_ORG`, `SENTRY_PROJECT` | No | Build | Source map upload, and the admin links to Sentry. |
| `SENTRY_AUTH_TOKEN` | **Yes** | Build | Source map upload only. Vercel only, never in GitHub Actions, never `NEXT_PUBLIC_`. |

The browser reads its values at build time, so any change needs a redeploy.

## Source maps

When `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` and `SENTRY_PROJECT` are set, the Vercel build uploads source maps for the release, then deletes them (`deleteSourcemapsAfterUpload`), so they are never served. The build log shows `Successfully uploaded source maps to Sentry`. Without the token, the build still succeeds, but stack traces show bundled code. Rotate the token in Sentry → Settings → Auth Tokens, then update it on Vercel.

## Sampling, cost and speed

- Errors are always sent. Server spans are sampled (above), and the SDK discards unsampled spans before sending them.
- Watch usage against the plan's monthly quota under Sentry → Settings → Subscription / Usage. Lower `SENTRY_TRACES_SAMPLE_RATE` first if spans approach it.
- The browser SDK is a separate chunk of about 69 KB gzip, fetched after hydration. `modules/sentry/browser-sdk.ts` names the SDK functions we use, so the unused parts of the SDK are left out; importing the whole namespace made the chunk about 168 KB. Shared first-load JS (gzip), measured from `next build`:
  - `main` before Sentry: 168.8 KB;
  - this branch, without a DSN: 169.2 KB, with no Sentry code;
  - this branch, with a DSN: 172.8 KB.

## Alerts

All alerts email the organization owner. Sentry's newer system splits them into monitors (what to detect) and alerts (who to tell).

| Alert | Rule | Repeat limit | Status |
|---|---|---|---|
| New production issue | A new issue whose event environment is `production` | 5 min | Created (id 6422217) |
| Issue spike | One issue seen more than 10 times in 5 minutes, any environment | 30 min per issue | Created and tested (id 6422215) |
| Error volume | More than 50 errors in the past hour, project-wide | Once per breach: the issue stays open until the count is 50 or below | Created (metric monitor 11097739). It emails through the high-priority alert below. |
| Send a notification for high priority issues | Sentry's default for new projects | Sentry default | Kept |
| Uptime | Sentry calls `GET https://campus-connect-cmps271.vercel.app/api/health` every minute, environment `production`. A 503 (any check in `outage`) or no answer is a failure. | Sentry default | Created by hand ("Uptime check for campus-connect-cmps271.vercel.app/api/health"). Emails the organization owner. |

The uptime monitor needs no app code. `/api/health` needs no sign-in, does not redirect and answers `Cache-Control: no-store`. It is not wrapped in `trackApiRequest`, so checks add no `app_logs` rows and do not count in `/admin/availability`. Each check runs one database read and one Gemini model lookup (no tokens).

"New production issue" filters on the event's environment because Sentry only accepts an environment in the alert itself once an event has arrived from it.

The error-volume monitor (Sentry → Monitors) counts errors over 1 hour.
- **Thresholds:** above 50 opens a high-priority issue; it resolves at 50 or below.
- **Email:** alerts set for all issues in the project also apply to monitors, so Sentry's default high-priority alert sends the email. A dedicated alert would only duplicate it.
- **Environment:** it counts all environments for now, because Sentry lists an environment only after an event has come from it. Once production has sent its first event, edit the monitor and set Environment to `production`.

Give teammates access via Sentry → Settings → Members before adding them to alerts.

## Triage workflow

1. **Email arrives.** Open the issue from the email.
2. **Read the tags:** `environment`, `release` (commit SHA), `route`, `digest`, `runtime` and `sentry_test`. An issue tagged `sentry_test` is a test; resolve it.
3. **Find the deployment:** in Vercel, the deployment whose commit matches `release`.
4. **Correlate.**
   - In `/admin/errors`, the same server error shows **Open this event in Sentry**, and the `digest` matches. The admin **Sentry** link opens the issue list.
   - Check `/admin/performance` and `/admin/availability` at the same time.
5. **Mitigate.** Choose the smallest safe fix: roll back the deployment in Vercel, turn off the failing optional provider, or fix forward.
6. **Close.** Resolve the issue, choosing "in the next release" when a fix is deploying. Record the detection, mitigation and recovery times as in the uptime runbook's evidence template.

## Testing

An administrator on preview (or on production with `SENTRY_TEST_ENABLED=true`) sees a **Sentry test** box on `/admin/health`:
- **Send test error to Sentry** sends a browser error.
- **Send server test error** calls `POST /api/monitoring/sentry-test`, which throws on the server.

Both attach fake private values that the scrubber must remove. The route answers 404 to everyone else, including when Sentry is off. Browser test events need a browser without an ad-blocker (see below).

## Disable and rollback

| Goal | Step |
|---|---|
| Turn Sentry off quickly | Set `SENTRY_ENABLED=false` on Vercel for the environment, then redeploy. The server, browser and test route all turn off. |
| Remove it from a deployment | Remove `NEXT_PUBLIC_SENTRY_DSN`, then redeploy. The build then contains no Sentry code. |
| Stop source map upload | Remove `SENTRY_AUTH_TOKEN`. |
| Silence alerts | Disable the alert in Sentry → Alerts. |
| Revoke a leaked DSN | Sentry → Project → Client Keys: disable the key, create a new one, update Vercel, redeploy. |
| Full rollback | Revert the SCRUM-317 merge. No database migration is involved. |

## Known limits

- **Ad-blockers.** Ad-blockers and browser privacy shields often block requests to `sentry.io`, so some browser errors never reach Sentry. They are still recorded in `/admin/errors` through `/api/log`. A tunnel route would work around this, but it adds a public forwarding endpoint, so it is off.
- **The build warning** `ACTION REQUIRED: export onRouterTransitionStart` is expected. It is for browser navigation tracing, which is deliberately off.
- **Gemini counts as down.** `/api/health` answers 503 when any check is an `outage`, the AI check included, so the uptime monitor reports the site down when only Gemini is unreachable, even though login, the feed, events and courses still work. A missing `GEMINI_API_KEY` is only `degraded` and still answers 200.
- **Pre-fix test events.** The first test events, from releases `e3c4410` and `d7d14c6`, kept the fake test query string and an encoded fake email. The scrubber was fixed in `783638e`. They hold only the built-in fake values; delete issue CAMPUSCONNECT-1 once the evidence is no longer needed.

## Verification record (28 Nov 2026, preview, release 783638e)

| Check | Result |
|---|---|
| Server test error | Issue CAMPUSCONNECT-1. Environment `preview`, release `783638e`. The stack trace shows `modules/sentry/server.ts` with source. User is the account id only. |
| Browser test error | Issue CAMPUSCONNECT-2. Environment `preview`, release `783638e`. Frames show `SentryTestPanel.tsx` and `browser.ts` with source. |
| Planted values | None found in the newest events: fake email, password, message body, search text, JWT, Bearer token or Supabase cookie. `query` arrives as `[redacted]`. |
| Grouping | Repeated test errors group into one issue per error, with one event per occurrence. |
| New-issue email | Delivered about 23 seconds after the first event (21:06:13 to 21:06:37, and 21:59:36 to 21:59:59 UTC). |
| Threshold alert | 13 server errors from 22:03:51 to 22:04:34 UTC. The Issue spike email arrived at 22:04:42, 14 seconds after the 11th error. |
| Duplicate suppression | 5 more errors at 22:05:34–22:05:49 sent no second email. |
| Access | `POST` and `GET /api/monitoring/sentry-test` answer 404 to a student and a logged-out visitor. A student does not see the test box. |
| Source maps | `.map` for the page's scripts: 404 (10 of 10). |
| Routes | Same as `main` plus `/api/monitoring/sentry-test`; no `/sentry-tunnel`. |
| Spans | 23 transactions accepted by Sentry; unsampled spans discarded by the SDK. |
