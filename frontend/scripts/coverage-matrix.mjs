import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const location = path.resolve("coverage/unit/coverage-summary.json");
const categories = [
  ["Authentication and permissions", /(?:auth|account|role|permission|rls|session|verif|password)/i],
  ["Posts and feed", /(?:post|feed|comment|categor|search)/i],
  ["Events and reminders", /(?:event|remind)/i],
  ["Courses and reviews", /(?:course|review|rating|resis)/i],
  ["Planner", /(?:plann|calendar|schedule|conflict)/i],
  ["AI integration", /(?:assistant|ai|embed|elective|recommend)/i],
  ["Messaging", /(?:messag|notif|inbox)/i],
  ["Moderation", /(?:moderat|report|flag)/i],
];
function groupFor(file) {
  const normalized = file.replaceAll("\\", "/");
  for (const [group, test] of categories) if (test.test(normalized)) return group;
  return "Other";
}
function pct(covered, total) { return total ? `${(covered / total * 100).toFixed(1)}%` : "N/A"; }
function escapeCell(s) { return String(s).replaceAll("|", "\\|"); }
const lines = [
  "# SCRUM-316: Automated coverage matrix (initial measurement)",
  "",
  "Generated from Vitest V8 unit coverage summary. Not evidence of E2E, SQL RLS, or full-system coverage.",
  "",
];
if (!existsSync(location)) {
  lines.push("**Coverage summary unavailable.** `npm run test:coverage` may have failed. No percentages are claimed.");
} else {
  const data = JSON.parse(readFileSync(location, "utf8"));
  const groups = new Map();
  for (const [file, metrics] of Object.entries(data)) {
    if (file === "total") continue;
    const group = groupFor(file);
    if (!groups.has(group)) groups.set(group, { files: 0, lines: { covered: 0, total: 0 }, branches: { covered: 0, total: 0 }, functions: { covered: 0, total: 0 }, statements: { covered: 0, total: 0 } });
    const g = groups.get(group); g.files++;
    for (const kind of ["lines", "branches", "functions", "statements"]) {
      g[kind].covered += metrics[kind]?.covered || 0;
      g[kind].total += metrics[kind]?.total || 0;
    }
  }
  lines.push("| Feature (heuristic path grouping) | Files | Lines | Branches | Functions | Statements |", "|---|---:|---:|---:|---:|---:|");
  for (const [name, g] of groups) {
    lines.push(`| ${escapeCell(name)} | ${g.files} | ${pct(g.lines.covered, g.lines.total)} | ${pct(g.branches.covered, g.branches.total)} | ${pct(g.functions.covered, g.functions.total)} | ${pct(g.statements.covered, g.statements.total)} |`);
  }
  lines.push("", "**Overall**: " + (["lines", "branches", "functions", "statements"].map(k => `${k} ${data.total?.[k]?.pct ?? "N/A"}%`).join("; ")) + ".", "", "The feature mapping above is a filename heuristic. Review ownership and module boundaries before using it for acceptance criteria.");
}
lines.push("", "## Manual follow-up matrix", "", "| Feature | Unit/integration gap | E2E workflow evidence | Owner | Corrective follow-up |", "|---|---|---|---|---|", "| Authentication/roles/RLS | Audit instrumented code and SQL test coverage | To verify | TBD | TBD |", "| Posts/feed filters | Audit | To verify | TBD | TBD |", "| Events/reminders | Audit | To verify | TBD | TBD |", "| Courses/reviews | Audit | To verify | TBD | TBD |", "| Planner | Audit | To verify | TBD | TBD |", "| AI boundaries | Audit | To verify | TBD | TBD |", "| Messaging/moderation | Audit | To verify | TBD | TBD |", "", "## Limitations", "", "- V8 coverage here covers Vitest-instrumented TypeScript/JavaScript, not SQL database policy execution or Node `--test` suites.", "- Browser E2E success is separate from line coverage; coordinate E2E evidence with SCRUM-308.", "- No coverage regression threshold is enabled until a real baseline is recorded and agreed with owners.");
writeFileSync("coverage-matrix.md", lines.join("\n") + "\n");
console.log("Wrote coverage-matrix.md");
