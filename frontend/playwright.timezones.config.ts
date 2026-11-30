import { defineConfig, devices } from "@playwright/test";
import mainConfig from "./playwright.config";

/**
 * SCRUM-308: the date-sensitive browser specs (calendar and planner weeks,
 * events, message days, notification times) on a device in UTC and then on
 * one in Beirut. Campus times are Beirut times, so both runs must show the
 * same days and times. The Beirut run waits for the UTC one: they share the
 * in-memory mock and its serial fixtures. The server keeps the machine's zone
 * (UTC in CI); the browser's zone is what changes here.
 */
const chrome = { ...devices["Desktop Chrome"], ...(process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {}) };

// Spread, not defineConfig(mainConfig, ...), which would keep its chromium project too.
export default defineConfig({
  ...mainConfig,
  testMatch: /[\\/](?:planner|planner-polish|events|notifications|messaging|messaging-polish|elective-schedule)\.spec\.ts$/,
  projects: [
    { name: "utc", use: { ...chrome, timezoneId: "UTC" } },
    { name: "beirut", use: { ...chrome, timezoneId: "Asia/Beirut" }, dependencies: ["utc"] },
  ],
});
