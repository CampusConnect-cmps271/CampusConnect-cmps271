import AxeBuilder from "@axe-core/playwright";
import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { solidPng } from "../e2e/test-image";

/**
 * Post images: axe scans of the new-post form with images picked (their
 * previews and Remove buttons), a post showing them as a grid, and the feed
 * with its thumbnail and count. WCAG 2.0-2.2 A and AA at a 360px phone, a tablet and a
 * desktop; any serious or critical finding fails. A new author each run
 * (posts-<8 hex>), so reruns never meet the posting rate limit.
 */
const VIEWPORTS = [
  { name: "phone-360", width: 360, height: 740 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "desktop-1280", width: 1280, height: 800 },
];
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

test.describe.configure({ timeout: 300_000 });
test.use({ reducedMotion: "reduce" });

async function logIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("University email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("test-verified-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/(home|profile)$/, { timeout: 30_000 });
}

async function scan(page: Page, label: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const blocking = violations
    .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .map((violation) => `${violation.impact} ${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).slice(0, 3).join(" | ")}`);
  expect(blocking, label).toEqual([]);
  // Each page also has to fit the phone's width.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), label).toBeLessThanOrEqual(0);
}

async function pickImages(page: Page) {
  await page.getByLabel("Images (optional, up to 10)", { exact: true }).setInputFiles([
    { name: "poster.png", mimeType: "image/png", buffer: solidPng(1200, 900, [90, 30, 60]) },
    { name: "stall.png", mimeType: "image/png", buffer: solidPng(900, 1200, [30, 90, 60]) },
  ]);
  await expect(page.getByRole("button", { name: "Create post" })).toBeEnabled({ timeout: 30_000 });
}

test("the new-post form with images, the post's image grid and the feed's thumbnail have no serious or critical issues", async ({ page }) => {
  const title = `Club fair poster ${randomBytes(3).toString("hex")}`;
  await logIn(page, `posts-${randomBytes(4).toString("hex")}@mail.aub.edu`);

  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport);
    await page.goto("/posts/new", { waitUntil: "domcontentloaded", timeout: 60_000 });
    await pickImages(page);
    await scan(page, `/posts/new with images @ ${viewport.name}`);
  }

  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Category").selectOption("General");
  await page.getByLabel("Content").fill("The club fair is on Thursday in West Hall.");
  await page.getByRole("button", { name: "Create post" }).click();
  await expect(page).toHaveURL(/\/posts\/[0-9a-f-]{36}$/, { timeout: 30_000 });
  const postPath = new URL(page.url()).pathname;

  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport);
    await page.goto(postPath, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await expect(page.getByRole("link", { name: /^Image 2 of 2/ })).toBeVisible({ timeout: 20_000 });
    await scan(page, `${postPath} @ ${viewport.name}`);

    await page.goto("/home", { waitUntil: "domcontentloaded", timeout: 60_000 });
    await expect(page.getByRole("article").filter({ hasText: title }).locator("img")).toBeVisible({ timeout: 20_000 });
    await scan(page, `/home with a thumbnail @ ${viewport.name}`);
  }
});
