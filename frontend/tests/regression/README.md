# Core journey regression suite (SCRUM-273, SCRUM-308)

## Purpose

Run the critical journeys before merging: every browser test tagged `@critical`, on a desktop and on a 360px phone.
The tests use the same local mock Supabase backend and Chromium configuration as `npm run test:e2e`.
No production data or shared Supabase credentials are required.

## Covered journeys

`docs/TEST_MATRIX.md` lists each critical journey, its tests and its written exceptions.
The tag is a Playwright tag (`test("…", { tag: "@critical" }, …)`), so test titles stay the same.

| Spec | Tagged `@critical` |
| --- | --- |
| `account-pages`, `courses`, `messaging`, `community-journey` (SCRUM-273) | every test |
| `verification`, `login-verification`, `password-recovery` | sign up and verify, log in, password recovery |
| `post-edits`, `admin` | edit and delete a post; report and moderate; role changes; suspension |
| `events`, `clubs` | events with reminders, paging and going; the club directory |
| `reviews`, `electives` | review a course (and a stale edit, a report); elective recommendations |
| `planner`, `planner-polish` | plan with sections and conflicts; another student's plan |
| `communities`, `notifications` | community journey; a message's notification |

Tests also tagged `@desktop` check a layout that phones replace by design (the header's links, the notification bell button, the week grid).
The phone run skips them, and each of those journeys has its own phone test in the full suite.

## Commands (run from `frontend`)

```powershell
npm run test:regression   # @critical: desktop, then a 360px phone
npm run test:timezones    # date-sensitive specs on a UTC device, then a Beirut one
npm run test:e2e          # everything
npm run test:inventory    # regenerates docs/TEST_INVENTORY.md from the code
```

Playwright starts the isolated mock backend and the Next.js development server from `playwright.config.ts`.
The phone run waits for the desktop run, because both use the same in-memory mock and its serial fixtures.
To run one of them: `npx playwright test --config playwright.regression.config.ts --project=phone-360 --no-deps`.

To see which tests will run without starting the servers:

```powershell
npx playwright test --config playwright.regression.config.ts --list
```

## Determinism

- Tests that create data use unique ids or a fresh account per test (for example `post-edits`), or reset their mock in `beforeAll`.
- Waits are on what the page shows, never fixed sleeps.
- Time that matters is fixed with `page.clock` (notification times).
- The critical set passed 5 times in a row on each project (`--repeat-each=5`); see `docs/TEST_REPORT.md`.

## CI

`.github/workflows/frontend-tests.yml` runs `npm run test:e2e`, which includes every `@critical` test on the desktop.
CI keeps Playwright's default of no retries.
Each run in the job writes its own HTML report (`playwright-report/<run>/`), JUnit report (`playwright-report/junit/<run>.xml`) and failure traces (`test-results/<run>/`).
The `playwright-results` artifact keeps all three for 7 days.

## Failure diagnostics

Playwright uses `trace: retain-on-failure`.
Open a failed run's trace with `npx playwright show-trace <trace.zip>`.
Do not rerun tests against a real Supabase instance.
