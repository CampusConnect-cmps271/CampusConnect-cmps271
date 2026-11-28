/**
 * Structure check (SCRUM-238), run by `npm run lint` and so by CI.
 *
 * Database tests live in tests/db/, and `npm run test:db` only runs
 * tests/db/*.test.mjs. A test left at the old tests/ root would be skipped
 * silently, so fail loudly instead.
 */
import { readdirSync } from "node:fs";

const stray = readdirSync(new URL("../tests/", import.meta.url)).filter((name) => name.endsWith(".test.mjs"));

if (stray.length > 0) {
  console.error("Structure check failed: these tests are at the tests/ root, where npm run test:db does not run them:");
  for (const name of stray) console.error(`  tests/${name}`);
  console.error("Move each one to tests/db/ (git mv tests/<name>.test.mjs tests/db/) and add one ../ to its relative paths.");
  process.exit(1);
}

console.log("Structure check passed: no tests at the tests/ root.");
