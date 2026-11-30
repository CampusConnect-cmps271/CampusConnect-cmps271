import { expect, test, type Page } from "@playwright/test";

// SCRUM-308: joining and leaving a club, the critical "join a club" journey
// (mock-clubs.mjs mirrors the RLS: own row, as a member, verified clubs only).
const MOCK = "http://127.0.0.1:3101";
const joiner = "clubs-joiner@mail.aub.edu";

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("University email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("test-verified-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/home$/);
}

test("a student joins a verified club and leaves it, and each sticks", { tag: "@critical" }, async ({ page, request }) => {
  await request.post(`${MOCK}/test/reset?emails=${joiner}`);
  await login(page, joiner);
  await page.goto("/clubs/robotics-club");

  await page.getByRole("button", { name: "Join club" }).click();
  await expect(page.getByRole("button", { name: "Leave club" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("status").filter({ hasText: "You joined Robotics Club." })).toBeAttached();
  await page.reload();
  await expect(page.getByRole("button", { name: "Leave club" })).toBeVisible();

  await page.getByRole("button", { name: "Leave club" }).click();
  await expect(page.getByRole("button", { name: "Join club" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("status").filter({ hasText: "You left Robotics Club." })).toBeAttached();
  await page.reload();
  await expect(page.getByRole("button", { name: "Join club" })).toBeVisible();
});

test("an unverified club offers no Join, and its representative is never offered Leave", async ({ page }) => {
  const membership = page.getByRole("button", { name: /^(Join|Leave) club$/ });
  await login(page, joiner);
  await page.goto("/clubs/debate-society");
  await expect(page.getByRole("heading", { name: "Debate Society" })).toBeVisible();
  await expect(membership).toHaveCount(0);

  await page.context().clearCookies();
  await login(page, "clubs-representative@mail.aub.edu");
  await page.goto("/clubs/robotics-club");
  await expect(page.getByRole("link", { name: "New announcement" })).toBeVisible();
  await expect(membership).toHaveCount(0);
});
