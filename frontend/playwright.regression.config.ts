import { defineConfig, devices } from "@playwright/test";
import mainConfig from "./playwright.config";

/**
 * SP4-31 / SCRUM-273: focused, repeatable browser regression suite.
 *
 * Reuse the same mocked Supabase, Chromium configuration, and Next.js server
 * as the existing E2E tests. Selecting the proven journey specs avoids
 * duplicating tests or introducing another test environment.
 *
 * SCRUM-308: the suite is now every test tagged @critical (SCRUM-273's four
 * specs and one or more tests per critical journey: docs/TEST_MATRIX.md), on
 * a desktop and then on a 360px phone. The phone run waits for the desktop
 * one, because both use the same in-memory mock and its serial fixtures.
 * Tests also tagged @desktop check a layout that phones replace by design
 * (the header's links, the bell button, the week grid); the phone run skips
 * them, and each of those journeys has its own phone test in the full suite.
 */
const chrome = { ...devices["Desktop Chrome"], ...(process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {}) };

// Spread, not defineConfig(mainConfig, ...), which would keep its chromium project too.
export default defineConfig({
  ...mainConfig,
  grep: /@critical/,
  projects: [
    { name: "desktop", use: chrome },
    { name: "phone-360", use: { ...chrome, viewport: { width: 360, height: 800 } }, grepInvert: /@desktop/, dependencies: ["desktop"] },
  ],
});
