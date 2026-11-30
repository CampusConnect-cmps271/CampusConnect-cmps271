# SCRUM-316: Automated coverage matrix (initial measurement)

Generated from Vitest V8 unit coverage summary. Not evidence of E2E, SQL RLS, or full-system coverage.

| Feature (heuristic path grouping) | Files | Lines | Branches | Functions | Statements |
|---|---:|---:|---:|---:|---:|
| Authentication and permissions | 21 | 37.3% | 24.7% | 46.6% | 36.8% |
| AI integration | 49 | 73.8% | 63.8% | 76.1% | 73.8% |
| Other | 69 | 29.7% | 25.2% | 24.8% | 30.0% |
| Messaging | 23 | 22.2% | 23.0% | 14.6% | 21.8% |
| Posts and feed | 26 | 34.4% | 39.1% | 38.3% | 37.2% |
| Courses and reviews | 26 | 41.3% | 26.6% | 29.9% | 43.9% |
| Events and reminders | 14 | 28.2% | 22.8% | 15.5% | 28.6% |
| Moderation | 6 | 26.4% | 20.1% | 31.3% | 26.7% |
| Planner | 27 | 39.8% | 31.5% | 42.2% | 40.0% |

**Overall**: lines 39.62%; branches 34.06%; functions 40.33%; statements 41.03%.

The feature mapping above is a filename heuristic. Review ownership and module boundaries before using it for acceptance criteria.

## Manual follow-up matrix

| Feature | Unit/integration gap | E2E workflow evidence | Owner | Corrective follow-up |
|---|---|---|---|---|
| Authentication/roles/RLS | Audit instrumented code and SQL test coverage | To verify | TBD | TBD |
| Posts/feed filters | Audit | To verify | TBD | TBD |
| Events/reminders | Audit | To verify | TBD | TBD |
| Courses/reviews | Audit | To verify | TBD | TBD |
| Planner | Audit | To verify | TBD | TBD |
| AI boundaries | Audit | To verify | TBD | TBD |
| Messaging/moderation | Audit | To verify | TBD | TBD |

## Limitations

- V8 coverage here covers Vitest-instrumented TypeScript/JavaScript, not SQL database policy execution or Node `--test` suites.
- Browser E2E success is separate from line coverage; coordinate E2E evidence with SCRUM-308.
- Automated coverage regression thresholds are enabled in GitHub Actions. The current CI thresholds preserve the measured baseline but do not establish compliance with the 80% critical-module coverage target.
