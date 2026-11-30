# Campus assistant UI (SCRUM-302)

The assistant now uses a single chat workspace: three starter questions, a bounded
scrollable conversation and one question box. Starters fill the draft without
sending it. Answers use readable paragraphs and lists; numbered steps retain their
original numbers. Answer text remains escaped React text, with no HTML execution
or automatic creation of links from model output. Citations retain the existing
URL allowlist, source labels and retrieval dates under an expandable Sources
section. Insufficient-evidence notices remain visible before source expansion.

Enter sends the question; Shift+Enter inserts a new line. Composition keystrokes
and held-key repeats do not submit. While waiting the Ask button becomes
Stop; cancellation, timeouts and failures retain the draft. A draft typed while
an answer is in flight is preserved when that answer arrives. Try again is an
explicit user action. New conversation clears this student's saved chat and
returns focus to the composer. Privacy information remains available below it.

## Load-test compatibility

- The POST endpoint `/api/campus-assistant`, JSON question/history shape, server
  authentication, authorization, retrieval, rate limits and caching are unchanged.
  The page reuses the user ID from its existing authentication check; it adds no
  user lookup or Supabase request.
- A synchronous in-flight guard prevents duplicate submissions. Opening examples,
  sources or privacy information, restoring a chat, and changing viewport size
  do not trigger AI calls. There is no polling, preloading or automatic retry.
- The current question remains capped at 500 characters. Only the last three
  history turns, with each answer truncated to 600 characters, are sent. Restored
  client history is capped at 20 turns; source/result rendering adds no requests.
- Completed answer components are memoized so typing a draft does not reformat
  every previous answer. There are no new packages or third-party UI services.
- Stop aborts client waiting and prevents a late response being saved. Work the
  server already accepted may still complete; this is not a new backend job
  cancellation API.
- Existing load scripts and JMeter results remain unchanged. These checks verify
  request behavior, not an increased concurrent-user capacity. No production or
  live-provider load test was run for this UI change.

## Defects addressed

- A reply previously erased a follow-up draft typed while waiting. Draft clearing
  now applies only when the draft still matches the submitted question.
- Saved tab conversations previously used one unscoped key. They are now scoped
  to the authenticated user and the panel remounts on user changes, so a different
  student signing in on the same tab does not see the previous chat. Unscoped
  legacy history is not imported because its ownership cannot be verified.
- Cancellation testing caught an Ask/Stop button transition that could submit
  again after abort. Stable, distinct button keys and prevention of the stop
  click's default action avoid a second request.

## Verification

UI browser coverage includes sources, safe list rendering, uncertainty, malformed
responses, manual retry, cancellation/late responses, timeout, request counts,
restoration, account isolation, bounded history and 360/768/1440px layouts.
All assistant replies in browser tests are intercepted synthetic fixtures; tests
never invoke a live AI provider. Unit tests cover answer text/list preservation,
API contracts, schema, citations and existing personal-context helpers. The real
local-Supabase privacy integration suite requires a separately configured local
stack and was not used as evidence for this client-only change.


Validation result: 98 targeted unit/API/helper tests and all 13 assistant browser
checks passed. Type checking, changed-file ESLint, production build with synthetic
Supabase configuration and diff checks passed. Screenshots cover empty and answered
states at 360px, 768px and 1440px widths. The in-flight, Stop, retry and restoration
checks assert request counts; the long-history check asserts the unchanged 3-turn /
600-character payload bounds. No load-generation script or API/server module was
modified.
