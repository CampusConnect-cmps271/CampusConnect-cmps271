# Test report (SCRUM-308)

Branch `SCRUM-308-regression-coverage`, 30 November 2026. Updated the same day on `SCRUM-308-defect-fixes`, which fixed the five open defects: see [After the defect fixes](#after-the-defect-fixes).
The runs were local, on Windows with Node 22 and Chromium, against the mocked Supabase, unless marked CI.
What each journey's tests are: [TEST_MATRIX.md](TEST_MATRIX.md). Every test by file and title: [TEST_INVENTORY.md](TEST_INVENTORY.md) (`npm run test:inventory`).

## Counts by suite

Listed: what the code defines (`npm run test:inventory`). Before: `main` at ffc53d6, from the same script.

| Suite | Files | Tests listed (before) | Result of the last run |
| --- | ---: | ---: | --- |
| E2E (`npm run test:e2e`) | 36 (33) | 214 (200) | 213 passed, 1 `test.fixme` skipped |
| `@critical`, desktop + 360px (`npm run test:regression`) | 17 | 62 (0) | 62 + 56 passed (6 `@desktop` tests don't run on the phone) |
| Time zones, UTC + Beirut (`npm run test:timezones`) | 7 | 40 per zone | 40 + 40 passed |
| Accessibility (`npm run test:a11y`, Chromium + Firefox) | 5 | 16 (16) | 32 of 32 runs passed |
| Course cache config | 1 | 2 (2) | 2 passed |
| Auth context config | 1 | 11 (11) | 11 passed |
| Database and integration (`npm run test:db`) | 51 (49) | 692 (680) | 703 passed, 0 failed, 4 `todo` (event-consistency, already there) |
| Unit and API (`npm run test:unit`) | 124 (124) | 1089 titles, 1443 listed runs | 1697 of 1697 passed (158 file runs, with the two planner time-zone projects; `vitest list` lists an `it.each` table once, a run counts each case) |
| Performance, live smoke | 3 | 7 | not run: they measure timings or call real services, and aren't in CI |

Lint, typecheck and the production build pass.

The skipped test is course-discovery › optional filters and removable chips work without JavaScript. It is a teammate's `test.fixme` for a known limitation (docs/COURSE_DISCOVERY.md).

## Runs: expected and actual

These are the runs of the original report. Then, every test was expected to pass except two known-defect tests marked `test.fail()` (now fixed, and the marks removed):

- events › unknown event, plan and club links answer a real 404 (known defect: they answer 200)
- post-edits › of two tabs editing one post, the later save is told the post changed (known defect: it overwrites)

| Run | Command | Duration | Expected | Actual |
| --- | --- | --- | --- | --- |
| Full e2e, run 1 | `npm run test:e2e`, in 5 chunks of spec files (below) | 8.3 min | 211 pass, 2 expected fail, 1 skip | Chunk 5 first failed once (skillswap, a mock bug of this story: see the triage table). After the fix (01117eb), chunk 5 matched. |
| Full e2e, run 2 | same | 8.7 min | same | matched |
| Critical, desktop ×5 | `npm run test:regression -- --project=desktop --repeat-each=5` | 13.7 min | 310 pass | 310 passed. The first attempt was 274 of 310; see the triage table. |
| Critical, 360px ×5 | `… --project=phone-360 --no-deps --repeat-each=5` | 10.9 min | 280 pass | 280 passed |
| Time zones, UTC | `npm run test:timezones -- --project=utc` | 3.1 min | 39 pass, 1 expected fail | matched |
| Time zones, Beirut | `… --project=beirut --no-deps` | 3.0 min | same | matched |
| Accessibility | `npm run test:a11y` (one browser at a time) | 2.5 + 4.1 min | 32 pass | 32 passed |
| Course cache, auth context | their configs | 15 s, 21 s | 2 and 11 pass | matched |
| Database | `npm run test:db` | 41 s | 0 fail | 698 passed, 4 todo |
| Unit | `npm run test:unit` | 15 s | 0 fail | 1694 passed |
| CI (GitHub Actions) | Frontend checks: lint, types, unit, db, build, then e2e, course cache and auth context, each with its HTML and JUnit report | about 15 min | green | the PR's checks list each run on this branch |

The full suite ran in five chunks because this machine ran out of memory: a single background run was stopped at test 48. The chunks were:

1. account-pages to community-journey;
2. the course and elective specs;
3. events to performance;
4. the planner specs, post-edits and post-search;
5. ratings, reviews, skillswap, sprint5-polish and verification.

Each chunk starts its own mock and server. CI runs the suite whole.

## Determinism

- Fixtures:
  - every test that creates data either resets the accounts it uses (`POST /test/reset?emails=…`, or the mock's own reset in `beforeAll`) or uses unique ids and a fresh account (`post-edits`).
  - Event fixtures are dated relative to now, so they stay upcoming.
- Waits:
  - waits are on what the page shows. The new tests have no fixed sleeps.
  - `page.clock.setFixedTime` fixes the notification panel's "now" (notifications › a day after a message the panel files it under Earlier as yesterday, in Beirut time).
- Repeats: the critical set ran with `--repeat-each=5` on each project, and the full e2e suite ran twice.
- Retries: CI keeps its retry setting, which is Playwright's default of **0** (`retries` isn't set in `playwright.config.ts`). A flaky test fails CI rather than passing on a retry.

### Flaky triage

| Test | Symptom | Cause | Kind | Fix | After |
| --- | --- | --- | --- | --- | --- |
| 9 `@critical` tests:<br>account-pages › the profile saves validated edits…<br>communities › a student creates a course community…<br>password-recovery › recovery changes the password…<br>planner › a fresh student plans…, › another student gets a 404…, › a linked plan fills…<br>planner-polish › a course clash…<br>reviews › a student can report…, › a stale edit cannot replace… | Passed on the first repeat, failed on all four others (36 of 310) | Each met data its own earlier run had made: an edited profile, a used recovery code, a review, a community, plans, a fixed clash | Test isolation; not a product bug | `POST /test/reset?emails=…` clears just those accounts; each test calls it first (e0fa488) | 310/310 desktop, 280/280 phone |
| admin › a student reports a post, and a moderator removes it… | "Content removed and audit history preserved." not found when run with other tests | The queue dropped its result message once it emptied; timing decided whether the check saw it first | **Product bug** | Fixed in the app (ee00bb0) | Passes in every run since |
| notifications › the bell shows the count… (under `--grep @critical`) | "Notifications, 1 unread" not found, and the next tests didn't run | The serial spec's first, untagged test sends the messages the tagged ones read | Test selection | Tag the first test too | Passes |
| admin.spec, events.spec | One failure skipped the rest of the file | `serial` mode | Test config | `mode: "default"`: in order on one worker, but each test stands alone after the reset | — |
| 6 tests at 360px: account-pages › landing page…, events › a student pages through events…, notifications ×3, planner-polish › a course clash… | Header link, bell button or week grid not found | Phones replace those by design (menu, bell link, one day at a time) | Not a bug | Tagged `@desktop`; the phone run skips them, and each journey has its own phone test | 280/280 phone |
| skillswap › only the author edits or deletes a skill swap… (full run 1) | The deleted swap was still on the board | This story's new post-update handler in `mock-community.mjs` answered SkillSwap deletes too | Test mock bug, mine | It answers only for posts it holds (01117eb) | Passes in both full runs since |
| login-verification › an unexpected unverified sign-in session is cleared and redirected (CI, 1 of the first 2 runs) | Still "Logging in…" when the 5 s URL wait ended | The dev server compiling a route on its first visit outlasted the default wait; the spec already allowed 20 s for its first `/verify-email` visit, but not here | Timing, in a teammate's test | 20 s for every redirect after a login in that spec, as its first test had | Passes locally; CI below |

Apart from that CI timing case, no failure was random: each had a cause that reproduced, and none needed a retry.

## Coverage (SCRUM-316)

From `frontend/coverage-matrix.md` (SCRUM-316, 28 Nov, Vitest V8, unit tests only; not E2E or SQL coverage).
Overall: **lines 39.62%, branches 34.06%, functions 40.33%, statements 41.03%**.

| Feature (SCRUM-316's path grouping) | Lines | Branches | Functions | Statements |
| --- | ---: | ---: | ---: | ---: |
| Authentication and permissions | 37.3% | 24.7% | 46.6% | 36.8% |
| AI integration | 73.8% | 63.8% | 76.1% | 73.8% |
| Messaging | 22.2% | 23.0% | 14.6% | 21.8% |
| Posts and feed | 34.4% | 39.1% | 38.3% | 37.2% |
| Courses and reviews | 41.3% | 26.6% | 29.9% | 43.9% |
| Events and reminders | 28.2% | 22.8% | 15.5% | 28.6% |
| Moderation | 26.4% | 20.1% | 31.3% | 26.7% |
| Planner | 39.8% | 31.5% | 42.2% | 40.0% |
| Other | 29.7% | 25.2% | 24.8% | 30.0% |

This story adds browser and database tests, not unit tests, so these figures don't move. The low unit figures for messaging, events and moderation are where the new browser tests (admin, events) and db tests (cross-student-access) add the most.

## Defects found

Fixed here, each in its own commit (`SCRUM-308: fix … found by regression test`):

1. **The event page's Going text** (b149d65). It still said a going event lands on "your semester planner's calendar". Since the split (#90) it goes on the calendar, and the page now says "You're going: it's on your calendar."
2. **The role manager's role select had no name** (87c75c9). Screen readers heard only "combo box". It's now "Role for <email>", and "Role updated successfully." is announced.
3. **The moderation queue lost its result message** (ee00bb0). Deciding the last open report swapped the list for "Queue clear" and dropped "Content removed and audit history preserved." The message now stays above the empty state.

Found but left open by the original report, then fixed on `SCRUM-308-defect-fixes` (details under each):

1. **Unknown event, plan and club pages answer HTTP 200** (a soft 404).
   - They show "not found", but a loading screen above their `notFound()` makes Next send 200 once streaming starts.
   - Affected: `/events/[id]` (and `/edit`), `/planner/[id]`, `/clubs/[slug]` (and announcements).
   - Fixed: the list pages' loading screens moved into route groups, and the plan and club pages check their row in a layout above their own loading screen (as posts, messages and SkillSwap do).
   - Test: events › unknown event, plan and club links answer a real 404 (five paths, `test.fail()` removed).
2. **The second of two tabs editing one post silently overwrites the first.**
   - Fixed: the edit form sends the `edited_at` it loaded, and a save that no longer matches is refused with "This post changed since you opened it."
   - Test: post-edits › of two tabs editing one post… (`test.fail()` removed).
3. **A saved event that is cancelled silently disappears** from the student's saved list and calendar, and its link says "not found". The student is never told it was cancelled (no notification, no "cancelled" state).
   - Fixed (product decision: mark it, no notification): a new RLS policy (20261130100100) lets a student who saved an event read it after it's cancelled. It stays in their saved list and on their calendar as "(cancelled)", leaves the overlap check, and its page opens with the cancellation notice and only Not going / Unsave.
   - Tests: events › an event cancelled after a student saved it stays in their list and calendar, marked cancelled; db saved-cancelled-events.
4. **`post_upvotes` keeps Supabase's default grants to `anon`.** Its migration (20261011170000) grants to `authenticated` but never revokes, unlike later migrations. RLS has no `anon` policy, so signed-out visitors still get nothing, but RLS is the only barrier.
   - Fixed: migration 20261130100000 revokes everything from `anon` and leaves students select, insert and delete.
   - Tests: cross-student-access › gives signed-out visitors no access at all; › lets students select, insert and delete votes, nothing more.
5. **Admin times are in the device's time zone, unlabelled.** Account management's "until …" and the moderation queue's "First reported" use `toLocaleString()` without a zone; the rest of the app shows Beirut time.
   - Fixed: they, the audit log, review dates and saved-post dates use Beirut time (`formatCampusDateTime` and `formatCampusDate` in lib/campus-time.ts, unit-tested).

Already open elsewhere: PR #86 (SCRUM-302, campus assistant chat) is still open and isn't covered by these tests.

## After the defect fixes

Rerun on `SCRUM-308-defect-fixes`, 30 November 2026, same machine. Expected: every test passes; no `test.fail()` marks remain.

| Run | Command | Duration | Result |
| --- | --- | --- | --- |
| Full e2e | `npm run test:e2e`, in chunks of spec files | 12.0 min | 213 passed, 1 skipped (the `test.fixme`) |
| Critical, desktop + 360px | `npm run test:regression` | 5.0 min | 118 passed (62 + 56) |
| Time zones, UTC and Beirut | `npm run test:timezones -- --project=utc`, then `--project=beirut --no-deps` | 3.3 + 2.9 min | 40 + 40 passed |
| Accessibility | `npm run test:a11y` | 5.7 min | 32 passed |
| Database | `npm run test:db` | about 40 s | 703 passed, 4 todo |
| Unit | `npm run test:unit` | 13 s | 1697 passed |

Lint and typecheck pass.

Then `SCRUM-308-join-club` added joining and leaving a club (migration 20261130110000): e2e 216 tests in 37 files, `@critical` 63 (120 runs passed, desktop + 360px), accessibility 32 passed, database 698 listed in 52 files (709 passed, 4 todo).

## Known gaps

From TEST_MATRIX.md:

- **Clubs:** no last-page or empty-page test for the club directory. (Joining a club was missing too; `SCRUM-308-join-club` added it, with its tests.)
- **Events:** organizers creating and editing events have no browser test; the reminder notification is tested in the database only.
- **Feed:** no browser test pages through the feed itself (post search's pages are tested).
- **Search:** no phone-width test of the post search page.
- **Communities:** no paging test.
- **Notifications and messaging:** Realtime isn't mocked, so the tests reload where a live update would arrive. Comment, reply and removal notifications are tested in the database only.
- **External services:** email delivery, the AI providers and Sentry alerting are mocked or verified by hand (live smoke suite, SCRUM-317), not in CI.
- **Phone runs:** the 360px run skips the six `@desktop` tests; their journeys' own phone tests run in the full suite.
- **Time zones:** the time-zone runs change the browser's zone only. The server keeps the machine's zone (UTC in CI).
