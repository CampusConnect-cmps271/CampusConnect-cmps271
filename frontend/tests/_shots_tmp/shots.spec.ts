import { test, expect, type Page } from "@playwright/test";
const OUT = process.env.SHOT_DIR!;
async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("University email", { exact: true }).fill("skillswap-dana@mail.aub.edu");
  await page.getByLabel("Password", { exact: true }).fill("test-verified-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/home$/, { timeout: 30_000 });
}
const sizes = { phone: { width: 360, height: 740 }, desktop: { width: 1280, height: 800 } } as const;
for (const [label, size] of Object.entries(sizes)) {
  test(`redesigned pages at ${label}`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize(size);
    await login(page);
    const shot = async (name: string, path: string) => {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await page.screenshot({ path: `${OUT}/${label}-${name}.png`, fullPage: true });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      console.log(`SHOT ${label} ${name} overflow=${overflow}`);
    };
    await shot("home-feed", "/home");
    const first = page.getByRole("article").first().getByRole("link").first();
    await first.click();
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: `${OUT}/${label}-post.png`, fullPage: true });
    console.log(`SHOT ${label} post overflow=${await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)}`);
    await shot("saved", "/saved");
    await shot("courses", "/courses");
    await shot("events", "/events");
    await shot("messages", "/messages");
    await shot("planner", "/planner");
    await shot("electives", "/electives");
    await shot("electives-preferences", "/electives/preferences");
    await shot("skillswap", "/skillswap");
    await shot("skillswap-new", "/skillswap/new");
    await shot("notifications", "/notifications");
    await shot("clubs", "/clubs");
  });
}
