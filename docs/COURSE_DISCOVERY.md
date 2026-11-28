# Course discovery (SCRUM-299)

The catalogue starts with a course name/code search and a semester selector.
Department, credit, difficulty and workload bounds live under **More filters**.
That panel opens automatically when a bound or department is already applied,
including bookmarks and invalid ranges. Search uses native GET forms and filter
disclosures use native details controls. Full no-JavaScript navigation has the
existing streaming limitation documented below.

**Filtering by** chips remove one condition at a time. Removing a chip resets
pagination while preserving every other condition and the comparison selection.
Zero-credit bounds are kept. **Clear** removes all search conditions but retains
selected comparison courses. An unselected comparison starts as a short hint;
the existing complete selection panel appears once a course is selected.

Course cards retain their complete-description disclosure and have a clear
**View course** action. Details put credits, department and prerequisite status
near the top. Jump links lead to prerequisites, section times, and ratings/reviews.
Original catalogue prerequisite text and linked references are preserved; an
unverified requirement is never described as no requirement. Each imported
semester offering links to the existing authenticated **Add to schedule** flow.
Search queries, permissions and caching are unchanged. New filter/schedule links
disable speculative prefetch; schedule data loads through the existing handoff
when requested. No migration is needed.

Missing catalogue data is distinguished from a search with no matches. Empty
descriptions have an explicit fallback. Existing retry paths retain the requested
filters, and loading screens show decorative skeletons with a status announcement.

## Defects found

- Fixed: department navigation from course details discarded the selected
  semester, silently changing the catalogue scope. It now preserves semester
  and comparison selection. The course-discovery browser test covers this.
- Fixed on course routes: the skip link added its target ID to main after render,
  causing observed hydration mismatch warnings and leaving no static target for
  no-JavaScript navigation. Catalogue, detail, comparison, loading and missing
  course screens now render `id="main-content"` themselves. The shared skip-link
  component and unrelated routes remain outside this change.
- Open, pre-existing: with JavaScript disabled, Next.js loading-boundary streaming
  leaves course content in hidden completion containers. A real Chromium
  no-JavaScript context reproduced this: More filters exists in the DOM but is
  not visible. This requires an app-level streaming/fallback decision beyond the
  course UI changes. The intended no-JavaScript journey is recorded with
  `test.fixme` in course-discovery.spec.ts. Normal JavaScript-enabled browsing,
  native keyboard operation and server-rendered skip targets are covered by
  passing checks. No bot user-agent workaround is used.

## Verification

The feature browser tests cover keyboard access to More filters, individual chip
removal, zero-credit bounds, search/semester/selection retention, department
navigation, missing catalogue vs no matches, and schedule handoff. Screenshots
and viewport checks cover 360px mobile, 768px tablet and 1440px desktop details.
Existing course search, filtering, pagination/history, prerequisite, semester,
comparison, unavailable-data and authentication regression tests are included
in the validation run. Tests use synthetic local fixtures.


Validation result: 81 targeted course unit tests passed. The browser regression
run passed 31 of its initial 32 checks; the new URL-preservation assertion read
the URL before client navigation completed. Adding an explicit navigation wait
resolved that test, and all four new JavaScript-enabled discovery tests passed
in the focused run (including missing-catalogue coverage). Existing comparison,
search, filtering, history, authentication, detail and semester checks passed.
The separate no-JavaScript reproduction is recorded above as a known limitation.
Production build with local fixture configuration, type checks, changed-file
ESLint, diff checks and final responsive screenshot/search/chip checks passed.
