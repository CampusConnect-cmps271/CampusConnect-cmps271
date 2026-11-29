import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * SCRUM-304: axe scans of messaging and notifications with something on
 * them (accessibility.spec.ts scans the empty pages): an unread inbox, a
 * conversation, /notifications and the open bell. WCAG 2.0-2.2 A and AA at a
 * 360px phone, a tablet and a desktop; any serious or critical finding fails.
 * Each browser starts from a reset, so Chromium and Firefox see the same.
 */
const VIEWPORTS = [
  { name: "phone-360", width: 360, height: 740 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "desktop-1280", width: 1280, height: 800 },
];
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const hala = { email: "polish-hala@mail.aub.edu", id: "00000000-0000-4000-8000-0000000000e1" };
const yara = { email: "polish-yara@mail.aub.edu", id: "00000000-0000-4000-8000-0000000000e2", name: "Yara Khoury" };

test.describe.configure({ timeout: 300_000 });
test.use({ reducedMotion: "reduce" });

async function logIn(page: Page, email: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("University email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("test-verified-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/(home|profile)$/, { timeout: 30_000 });
}

function blocking(violations: Awaited<ReturnType<AxeBuilder["analyze"]>>["violations"]) {
  return violations
    .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .map((violation) => `${violation.impact} ${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).slice(0, 3).join(" | ")}`);
}

async function expectNoSeriousIssues(page: Page, path: string, ready: () => Promise<void>) {
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto(path, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await ready();
    const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(blocking(violations), `${path} @ ${viewport.name}`).toEqual([]);
  }
}

test("the inbox, a conversation, /notifications and the open bell have no serious or critical issues", async ({ page, request }) => {
  await request.post(`http://127.0.0.1:3101/test/messaging/reset?ids=${hala.id},${yara.id}`);
  await logIn(page, hala.email);
  await page.goto(`/profile/${yara.id}`);
  await page.getByRole("button", { name: `Message ${yara.name}`, exact: true }).click();
  await expect(page).toHaveURL(/\/messages\/[0-9a-f-]{36}$/, { timeout: 30_000 });
  const conversation = new URL(page.url()).pathname;
  const box = page.getByLabel(`Message ${yara.name}`, { exact: true });
  for (const text of ["Are you free to review the lab report?", "Library, third floor, after 4?"]) {
    await box.fill(text);
    await box.press("Enter");
    await expect(page.getByRole("log").getByText(text)).toBeVisible();
    await expect(page.getByRole("log").getByText("Sending…")).toHaveCount(0);
  }

  await logIn(page, yara.email);
  await expectNoSeriousIssues(page, "/messages", () => expect(page.getByRole("list", { name: "Conversations" })).toBeVisible());
  await expectNoSeriousIssues(page, "/notifications", () => expect(page.getByRole("heading", { level: 3, name: "Today" })).toBeVisible());

  // The bell's panel, open, before the conversation marks it read.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/messages");
  await page.getByRole("banner").getByRole("button", { name: /^Notifications/ }).click();
  await expect(page.getByRole("dialog", { name: "Notifications" }).getByRole("heading", { name: "Today" })).toBeVisible({ timeout: 20_000 });
  expect(blocking((await new AxeBuilder({ page }).withTags(TAGS).analyze()).violations), "open bell").toEqual([]);

  await expectNoSeriousIssues(page, conversation, () => expect(page.getByRole("log").getByText("Library, third floor, after 4?")).toBeVisible());
});
