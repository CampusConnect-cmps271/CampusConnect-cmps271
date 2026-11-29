import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * SCRUM-303: axe scans of the planner's views that accessibility.spec.ts
 * doesn't reach: a plan's week with an overlap, its Today view, and the
 * section picker, plus /planner with plans. WCAG 2.0-2.2 A and AA, at a 360px
 * phone, a tablet and a desktop; any serious or critical finding fails.
 * Chromium and Firefox run one after the other against the same mocked
 * backend, so the setup reuses a plan the first browser made.
 */
const VIEWPORTS = [
  { name: "phone-360", width: 360, height: 740 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "desktop-1280", width: 1280, height: 800 },
];
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

test.describe.configure({ timeout: 300_000 });
// The planner's fades and pop-ins stop under reduced motion, so axe never measures a half-drawn frame.
test.use({ reducedMotion: "reduce" });

async function logIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("University email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("test-verified-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/(home|profile)$/, { timeout: 30_000 });
}

/** A Spring 2027 plan with MATH 202's Section 2 and an item overlapping it; made once, then reused. */
async function preparedPlan(page: Page): Promise<{ plan: string; planCourseId: string }> {
  await page.goto("/planner");
  const existing = page.getByRole("link", { name: /^Spring 2027/ });
  if (await existing.count()) {
    await existing.click();
    await expect(page).toHaveURL(/\/planner\/[0-9a-f-]{36}$/);
  } else {
    await page.getByLabel("Term").selectOption("Spring 2027");
    await page.getByRole("button", { name: "Create plan" }).click();
    await expect(page).toHaveURL(/\/planner\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    await page.getByLabel("Search the catalogue").fill("MATH 202");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await page.getByRole("button", { name: "Add MATH 202 to this plan" }).click();
    const picker = page.getByRole("region", { name: "Choose a section of MATH 202" });
    await expect(picker.getByText(/^Linked: CRN/).first()).toBeVisible({ timeout: 20_000 });
    await picker.getByLabel(/^Section 2 · CRN 90012 · Lecture/).check();
    await picker.getByRole("button", { name: "Use this section" }).click();
    await expect(page).toHaveURL(/done=/, { timeout: 20_000 });
    await page.goto(`${new URL(page.url()).pathname}?week=2027-02-15`);
    const dialog = page.getByRole("dialog");
    await expect(async () => {
      if (!(await dialog.isVisible())) await page.getByRole("button", { name: "Add an item on Tue, 16 Feb 2027" }).click();
      await expect(dialog).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 20_000 });
    await dialog.getByLabel("Title").fill("Study group");
    await dialog.getByLabel("Starts").fill("11:30");
    await dialog.getByLabel("Ends").fill("12:30");
    await dialog.getByRole("button", { name: "Save item" }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
  }
  const article = page.getByRole("article", { name: /^MATH 202 / });
  const planCourseId = ((await article.getAttribute("id")) ?? "").replace(/^course-/, "");
  return { plan: new URL(page.url()).pathname, planCourseId };
}

async function expectNoSeriousIssues(page: Page, path: string, ready: () => Promise<void>) {
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto(path, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await ready();
    const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    const blocking = violations
      .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
      .map((violation) => `${violation.impact} ${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).slice(0, 3).join(" | ")}`);
    expect(blocking, `${path} @ ${viewport.name}`).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${path} @ ${viewport.name} fits`).toBeLessThanOrEqual(0);
  }
}

test("the planner's week, Today, section picker and plan list have no serious or critical issues", async ({ page }) => {
  await logIn(page, "planner-a11y@mail.aub.edu");
  const { plan, planCourseId } = await preparedPlan(page);

  await expectNoSeriousIssues(page, "/planner", () => expect(page.getByRole("heading", { level: 1, name: "Semester planner" })).toBeVisible());
  await expectNoSeriousIssues(page, `${plan}?week=2027-02-15`, () => expect(page.getByRole("heading", { name: "1 conflict found" })).toBeVisible());
  await expectNoSeriousIssues(page, `${plan}?view=today`, () => expect(page.getByRole("heading", { level: 2, name: /^Today, / })).toBeVisible());

  // A section highlighted: its times lit, the rest dimmed, the "Highlighting …" line shown.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${plan}?week=2027-02-15`);
  const section = page.getByRole("article", { name: /^MATH 202 / }).getByRole("button", { name: /^Section 2 · CRN 90012/ });
  await expect(async () => {
    if ((await section.getAttribute("aria-pressed")) !== "true") await section.click();
    await expect(section).toHaveAttribute("aria-pressed", "true", { timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  await expect(page.getByText(/^Highlighting/)).toBeVisible();
  const highlighted = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect(highlighted.violations.filter((violation) => violation.impact === "serious" || violation.impact === "critical").map((violation) => violation.id)).toEqual([]);
  await expectNoSeriousIssues(page, `${plan}?sections=${planCourseId}#course-${planCourseId}`, () =>
    expect(page.getByRole("region", { name: "Choose a section of MATH 202" }).getByText(/^Linked: CRN/).first()).toBeVisible({ timeout: 20_000 }),
  );
});

test("Today with entries on it has no serious or critical issues", async ({ page }) => {
  // This student starts with a plan around today (mock-planner.mjs), with entries that overlap.
  await logIn(page, "planner-tz@mail.aub.edu");
  await page.goto("/calendar?view=today");
  await expect(page).toHaveURL(/\?view=today#calendar$/, { timeout: 20_000 });
  const path = new URL(page.url()).pathname + "?view=today";
  await expectNoSeriousIssues(page, path, () => expect(page.getByRole("list", { name: "Today" })).toBeVisible());
});
