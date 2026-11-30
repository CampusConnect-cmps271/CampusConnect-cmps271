import { defineConfig, devices } from "@playwright/test";

// SCRUM-308: in CI each run (PLAYWRIGHT_REPORT_NAME, set per workflow step)
// writes its own HTML report, JUnit report and failure traces, so a later run
// in the same job doesn't replace them. Locally, the list reporter only.
const reportName = process.env.PLAYWRIGHT_REPORT_NAME ?? "e2e";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  testIgnore: ["**/catalogue-cache.spec.ts", "**/auth-context.spec.ts"],
  forbidOnly: Boolean(process.env.CI),
  // CI runs against `next dev`, which compiles on demand, so one slow login or
  // navigation can fail an unrelated test. A test that passes on retry is
  // reported as flaky, not failed; one that is really broken fails every try.
  retries: process.env.CI ? 2 : 0,
  workers: 2,
  reporter: process.env.CI
    ? [["list"], ["html", { open: "never", outputFolder: `playwright-report/${reportName}` }], ["junit", { outputFile: `playwright-report/junit/${reportName}.xml` }]]
    : "list",
  ...(process.env.CI ? { outputDir: `test-results/${reportName}` } : {}),
  use: {
    baseURL: "http://127.0.0.1:3100",
    trace: "retain-on-failure",
  },
  projects: [{
    name: "chromium",
    use: { ...devices["Desktop Chrome"], ...(process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {}) },
  }],
  webServer: [{
    command: "node tests/e2e/mock-supabase.mjs",
    url: "http://127.0.0.1:3101/health",
    reuseExistingServer: false,
  }, {
    command: "npm run dev -- --hostname 127.0.0.1 --port 3100",
    // /home (a redirect when signed out) compiles the signed-in layout and
    // header before the first test, so logins do not wait on a cold compile.
    url: "http://127.0.0.1:3100/home",
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:3101",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_only",
      SUPABASE_SECRET_KEY: "sb_secret_test_only",
      // Per-account failure fixtures exercise the caller path. The dedicated
      // catalogue cache suite tests actual cross-request caching separately.
      COURSE_CATALOGUE_CACHE_ENABLED: "false",
      AUTH_LIVE_CONTEXT_ENABLED: "false",
      // Browser fixtures must never contact the real shared cache.
      UPSTASH_REDIS_REST_URL: "",
      UPSTASH_REDIS_REST_TOKEN: "",
      NEXT_PUBLIC_ALLOWED_EMAIL_DOMAINS: "mail.aub.edu",
    },
  }],
});
