import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * SCRUM-305: axe scans of SkillSwap with something on it (accessibility.spec.ts
 * scans the empty board): the board with a marked search result and with no
 * results, a post's details with a link, the new form with its errors, and
 * the edit form. WCAG 2.0-2.2 A and AA at a 360px phone, a tablet and a
 * desktop; any serious or critical finding fails. Each browser starts from a
 * reset, so Chromium and Firefox see the same.
 */
const VIEWPORTS = [
  { name: "phone-360", width: 360, height: 740 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "desktop-1280", width: 1280, height: 800 },
];
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const sami = { email: "skillswap-sami@mail.aub.edu", name: "Sami Haddad" };
const dana = { email: "skillswap-dana@mail.aub.edu" };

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

async function scan(page: Page, label: string) {
  expect(blocking((await new AxeBuilder({ page }).withTags(TAGS).analyze()).violations), label).toEqual([]);
}

async function expectNoSeriousIssues(page: Page, path: string, ready: () => Promise<void>) {
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto(path, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await ready();
    await scan(page, `${path} @ ${viewport.name}`);
  }
}

test("the board, a skill swap, and the new and edit forms have no serious or critical issues", async ({ page, request }) => {
  await request.post("http://127.0.0.1:3101/test/skillswap/reset");

  await logIn(page, sami.email);
  await page.goto("/skillswap/new");
  await page.getByLabel("I can teach").fill("Python for CMPS 200");
  await page.getByLabel("I want to learn").fill("Conversational French");
  await page.getByLabel(/Extra details/).fill("Notes: https://www.notion.so/sami/python-notes");
  await page.getByRole("button", { name: "Post skill swap" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Skill swap posted." })).toBeVisible({ timeout: 30_000 });
  const post = new URL(page.url()).pathname;

  await expectNoSeriousIssues(page, `/skillswap${post.replace("/posts", "")}/edit`, () =>
    expect(page.getByLabel("I can teach")).toHaveValue("Python for CMPS 200"),
  );

  await logIn(page, dana.email);
  await expectNoSeriousIssues(page, "/skillswap?q=python", () =>
    expect(page.getByRole("article").locator("mark")).toHaveText(["Python"]),
  );
  await expectNoSeriousIssues(page, "/skillswap?q=python&in=learn", () =>
    expect(page.getByRole("heading", { name: "No matches for “python”" })).toBeVisible(),
  );
  await expectNoSeriousIssues(page, post, () =>
    expect(page.getByRole("button", { name: `Message ${sami.name}`, exact: true })).toBeVisible(),
  );

  // The new form, with the errors a blank submit shows.
  await expectNoSeriousIssues(page, "/skillswap/new", async () => {
    await page.getByRole("button", { name: "Post skill swap" }).click();
    await expect(page.getByText("Tell students what you can teach.")).toBeVisible();
  });
});
