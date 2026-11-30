import { randomBytes } from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";

// SCRUM-308: editing and deleting a post, which had no browser test, and the
// stale cases around them: an edit form left open in another tab, and an old
// link to a deleted post. Each test signs in a new author
// (posts-<8 hex>@mail.aub.edu in mock-supabase.mjs) and posts a uniquely
// titled post, so reruns and --repeat-each never meet the posting rate limit
// or each other's posts. The posts live in mock-community.mjs.
test.describe.configure({ timeout: 120_000 });

const freshAuthor = () => `posts-${randomBytes(4).toString("hex")}@mail.aub.edu`;
const uniqueTitle = (what: string) => `${what} ${randomBytes(3).toString("hex")}`;

async function logIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("University email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("test-verified-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/(home|profile)$/, { timeout: 30_000 });
}

/** Publishes a post and returns its page's path. */
async function createPost(page: Page, title: string, body: string) {
  await page.goto("/posts/new");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Category").selectOption("General");
  await page.getByLabel("Content").fill(body);
  await page.getByRole("button", { name: "Create post" }).click();
  await expect(page).toHaveURL(/\/posts\/[0-9a-f-]{36}$/, { timeout: 20_000 });
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible({ timeout: 20_000 });
  return new URL(page.url()).pathname;
}

async function deletePost(page: Page, path: string) {
  await page.goto(path);
  await page.getByRole("button", { name: "Delete post" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Delete this post?" });
  await dialog.getByRole("button", { name: "Yes, delete" }).click();
  await expect(page).toHaveURL(/\/home$/, { timeout: 20_000 });
}

/** Two tabs of one signed-in author. */
async function twoTabs(browser: Browser, email: string) {
  const context = await browser.newContext();
  const first = await context.newPage();
  await logIn(first, email);
  const second = await context.newPage();
  return { context, first, second };
}

test("a student edits and deletes their post, and its old link is then not found", { tag: "@critical" }, async ({ page }) => {
  const title = uniqueTitle("Quiet study spots");
  await logIn(page, freshAuthor());
  const path = await createPost(page, title, "Jafet's third floor is quiet after 6pm.");

  await test.step("an edit shows at once and says when it was made", async () => {
    await page.getByRole("link", { name: "Edit post" }).click();
    await expect(page).toHaveURL(new RegExp(`${path}/edit$`), { timeout: 20_000 });
    await page.getByLabel("Content").fill("Jafet's third floor is quiet after 6pm, and Nicely's basement all day.");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`), { timeout: 20_000 });
    await expect(page.getByText("Nicely's basement all day.")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/^Last edited /)).toBeVisible();
  });

  await test.step("a blank edit is refused and changes nothing", async () => {
    await page.goto(`${path}/edit`);
    await page.getByLabel("Title").fill("");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page).toHaveURL(new RegExp(`${path}/edit$`));
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  });

  await test.step("deleting it takes it off the feed, and its old link answers 404", async () => {
    await deletePost(page, path);
    await expect(page.getByRole("article").filter({ hasText: title })).toHaveCount(0);
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "This page could not be found." })).toBeVisible();
    expect((await page.goto(`${path}/edit`))?.status()).toBe(404);
  });
});

test("a post deleted in one tab can't be saved from an edit form left open in another", async ({ browser }) => {
  const { context, first, second } = await twoTabs(browser, freshAuthor());
  try {
    const title = uniqueTitle("Lost calculator");
    const path = await createPost(first, title, "Left a TI-84 in Bliss 205.");
    await second.goto(`${path}/edit`);
    await expect(second.getByLabel("Content")).toHaveValue("Left a TI-84 in Bliss 205.");

    await deletePost(first, path);

    await second.getByLabel("Content").fill("Left a TI-84 in Bliss 205. Found it, thanks!");
    await second.getByRole("button", { name: "Save changes" }).click();
    await expect(second.getByRole("alert").filter({ hasText: "Post not found or you cannot edit it." })).toBeVisible({ timeout: 20_000 });
    // The edit didn't bring it back.
    expect((await first.goto(path))?.status()).toBe(404);
  } finally {
    await context.close();
  }
});

// Known defect (docs/TEST_REPORT.md, "Defects found"): post edits have no
// stale-write check, so the second of two tabs to save silently replaces the
// first's edit. Course reviews refuse that case; posts should too. Marked as
// failing on purpose: when it is fixed this test passes, Playwright reports
// that, and the mark should go.
test("of two tabs editing one post, the later save is told the post changed (known defect: it overwrites)", async ({ browser }) => {
  test.fail();
  const { context, first, second } = await twoTabs(browser, freshAuthor());
  try {
    const path = await createPost(first, uniqueTitle("Ride to Byblos"), "Leaving Bliss gate at 4pm Friday.");
    await first.goto(`${path}/edit`);
    await second.goto(`${path}/edit`);

    await first.getByLabel("Content").fill("Leaving Bliss gate at 5pm Friday. Two seats left.");
    await first.getByRole("button", { name: "Save changes" }).click();
    await expect(first).toHaveURL(new RegExp(`${path}$`), { timeout: 20_000 });

    await second.getByLabel("Content").fill("Leaving Bliss gate at 4pm Friday. One seat left.");
    await second.getByRole("button", { name: "Save changes" }).click();
    // The form's own alert (Next's route announcer is an alert too), and no save.
    await expect(second.locator("form").getByRole("alert")).toBeVisible({ timeout: 10_000 });
    await expect(second).toHaveURL(new RegExp(`${path}/edit$`));
    await first.goto(path);
    await expect(first.getByText("Two seats left.")).toBeVisible();
  } finally {
    await context.close();
  }
});
