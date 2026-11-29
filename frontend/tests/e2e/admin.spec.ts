import { expect, test, type Page } from "@playwright/test";

// SCRUM-308: the administrator and moderator journeys, which had no browser
// test: reporting a post and a moderator removing it, an administrator
// changing a role, and suspending and restoring an account, with the
// role-based access around each. Against the mocked Supabase
// (mock-admin.mjs); the rules themselves (RLS, audit rows, refusals) are
// tested on the real migrations in tests/db/roles-permissions, moderation and
// suspension-visibility.
const root = "admin-root@mail.aub.edu";
const moderator = "admin-mod@mail.aub.edu";
const sara = "admin-sara@mail.aub.edu";
const reporter = "admin-reporter@mail.aub.edu";
const POST = "/posts/00000000-0000-4000-b000-000000000301";
const MOCK = "http://127.0.0.1:3101";

// In order on one worker (they share the mock's accounts), but each stands alone after the reset.
test.describe.configure({ mode: "default", timeout: 120_000 });

async function logIn(page: Page, email: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("University email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("test-verified-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/(home|profile)$/, { timeout: 30_000 });
}

test.beforeAll(async ({ request }) => {
  await request.post(`${MOCK}/test/admin/reset`);
});

test("a student reports a post, and a moderator removes it from the queue", { tag: "@critical" }, async ({ page }) => {
  await test.step("a student who isn't a moderator can't open the queue", async () => {
    await logIn(page, reporter);
    await page.goto("/moderation");
    await expect(page).toHaveURL(/\/profile$/, { timeout: 20_000 });
  });

  await test.step("the student reports the post", async () => {
    await page.goto(POST);
    await expect(page.getByRole("heading", { level: 1, name: "Selling past exam answers" })).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: "Report post" }).click();
    await page.getByLabel("Reason").selectOption("spam");
    await page.getByLabel("Details (optional)").fill("Offering exam answers.");
    await page.getByRole("button", { name: "Submit report" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Report submitted." })).toBeVisible({ timeout: 20_000 });
  });

  await test.step("a moderator sees it in the queue and removes it with a reason", async () => {
    await logIn(page, moderator);
    await page.goto("/moderation");
    const item = page.getByRole("article").filter({ hasText: "Selling past exam answers" });
    await expect(item).toContainText("Reasons: spam");
    // A decision needs a reason of three characters or more.
    await item.getByLabel(/Decision reason/).fill("Selling exam answers breaks the academic integrity rules.");
    await item.getByRole("button", { name: "Remove content" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Content removed and audit history preserved." })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("heading", { name: "Queue clear" })).toBeVisible({ timeout: 20_000 });
  });

  await test.step("the post now reads as removed, for its author too", async () => {
    await logIn(page, sara);
    await page.goto(POST);
    await expect(page.getByRole("heading", { level: 1, name: "Removed by a moderator" })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("DM me for the CMPS 202 final answers.")).toHaveCount(0);
  });
});

test("an administrator changes a role, and only administrators can", { tag: "@critical" }, async ({ page }) => {
  await test.step("a moderator can't open role management or call its API", async () => {
    await logIn(page, moderator);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/profile$/, { timeout: 20_000 });
    const status = await page.evaluate(async (userId) => {
      const response = await fetch("/api/admin/roles", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId, role: "administrator" }) });
      return response.status;
    }, "00000000-0000-4000-8000-0000000000d6");
    expect(status).toBe(403);
  });

  await test.step("an administrator makes a student a moderator, and it sticks", async () => {
    await logIn(page, root);
    await page.goto("/admin");
    await expect(page.getByRole("heading", { level: 1, name: "User roles" })).toBeVisible({ timeout: 20_000 });
    const role = page.getByLabel(`Role for ${sara}`);
    await expect(role).toHaveValue("student");
    await role.selectOption("moderator");
    await expect(page.getByRole("status").filter({ hasText: "Role updated successfully." })).toBeVisible({ timeout: 20_000 });
    await page.reload();
    await expect(page.getByLabel(`Role for ${sara}`)).toHaveValue("moderator");
  });

  await test.step("the new moderator can open the queue; a student can't", async () => {
    await logIn(page, sara);
    await page.goto("/moderation");
    await expect(page.getByRole("heading", { level: 1, name: "Moderation queue" })).toBeVisible({ timeout: 20_000 });
    await logIn(page, reporter);
    await page.goto("/moderation");
    await expect(page).toHaveURL(/\/profile$/, { timeout: 20_000 });
  });
});

test("an administrator suspends an account, which can't sign in until the suspension is lifted", { tag: "@critical" }, async ({ page }) => {
  await test.step("a non-administrator can't open account management", async () => {
    await logIn(page, moderator);
    await page.goto("/admin/accounts");
    await expect(page).toHaveURL(/\/profile$/, { timeout: 20_000 });
  });

  const account = page.getByRole("article").filter({ hasText: reporter });

  await test.step("the administrator suspends the student for 7 days, with a reason", async () => {
    await logIn(page, root);
    await page.goto("/admin/accounts");
    await expect(page.getByRole("heading", { level: 1, name: "Account management" })).toBeVisible({ timeout: 20_000 });
    await page.getByLabel("Find account by university email").fill(reporter);
    await expect(page.getByRole("article")).toHaveCount(1);
    await account.getByRole("button", { name: "Suspend" }).click();
    // The reason must be three characters or more before Suspend account works.
    await expect(account.getByRole("button", { name: "Suspend account" })).toBeDisabled();
    await account.getByLabel("Reason").fill("Repeated spam reports against other students.");
    await account.getByLabel("Duration").selectOption("7d");
    await account.getByRole("button", { name: "Suspend account" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Account suspended and audit entry recorded." })).toBeVisible({ timeout: 20_000 });
    await expect(account.getByText("Suspended", { exact: true })).toBeVisible({ timeout: 20_000 });
  });

  await test.step("the suspended student can't sign in, and is told why", async () => {
    await page.context().clearCookies();
    await page.goto("/login");
    await page.getByLabel("University email", { exact: true }).fill(reporter);
    await page.getByLabel("Password", { exact: true }).fill("test-verified-password");
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(page.getByText(/Your account is suspended.*Repeated spam reports against other students\./)).toBeVisible({ timeout: 20_000 });
    await expect(page).toHaveURL(/\/login/);
  });

  await test.step("lifting the suspension restores access", async () => {
    await logIn(page, root);
    await page.goto("/admin/accounts");
    await page.getByLabel("Find account by university email").fill(reporter);
    await account.getByRole("button", { name: "Review suspension" }).click();
    await account.getByLabel("Reason").fill("Appeal accepted.");
    await account.getByRole("button", { name: "Lift suspension" }).click();
    await expect(account.getByText("Active", { exact: true })).toBeVisible({ timeout: 20_000 });
    await logIn(page, reporter);
  });
});
