import { expect, test, type Page } from "@playwright/test";

const email = "student@mail.aub.edu";

async function logIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("University email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("test-verified-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/(home|profile)$/);
}

async function createPost(page: Page, title: string, body: string) {
  await page.goto("/posts/new");
  await page.getByLabel("Title").fill(title);
  await page.getByRole("group", { name: "Category" }).getByRole("button", { name: "General" }).click();
  await page.getByLabel("Details").fill(body);
  await page.getByRole("button", { name: "Publish post" }).click();
  // The first visit to a post page compiles it in dev, which can outlast 5s.
  await expect(page).toHaveURL(/\/posts\/[0-9a-f-]{36}$/, { timeout: 20_000 });
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible({ timeout: 20_000 });
}

// The posts, comments, upvotes and saved posts live in one in-memory fixture
// that these tests share, so they run one after another.
test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ request }) => {
  await request.post("http://127.0.0.1:3101/test/community/reset");
});

test.describe("signed-out visitors", { tag: "@critical" }, () => {
  for (const path of ["/saved", "/posts/new"]) {
    test(`${path} sends a signed-out visitor to login`, async ({ page }) => {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(path)}$`));
    });
  }
});

test.describe("student journey", { tag: "@critical" }, () => {
  const title = "E2E journey: where to find quiet study space";

  test.beforeEach(async ({ page }) => {
    await logIn(page);
  });

  test("a student publishes a post that appears in the feed", async ({ page }) => {
    await createPost(page, title, "Looking for quiet study spots near the library.");

    await page.goto("/home");
    const card = page.getByRole("article").filter({ hasText: title });
    await expect(card).toBeVisible();
    await expect(card).toContainText("General");
    await expect(card.getByRole("button", { name: /, 0 votes$/ })).toBeVisible();
  });

  test("feed filter chips preserve the other selection and reset cleanly", async ({ page }) => {
    await page.goto("/home");
    const filters = page.getByRole("navigation", { name: "Filter posts" });
    await page.getByRole("group", { name: "Sort posts" }).getByRole("link", { name: "Top", exact: true }).click();
    await expect(page).toHaveURL(/\/home\?sort=top$/);
    await filters.getByRole("link", { name: "General", exact: true }).click();
    await expect(page).toHaveURL(/\/home\?(category=General&sort=top|sort=top&category=General)/);
    await expect(filters.getByRole("link", { name: "General", exact: true })).toHaveAttribute("aria-current", "true");
    // "All" clears the category and keeps the sort.
    await filters.getByRole("link", { name: "All", exact: true }).click();
    await expect(page).toHaveURL(/\/home\?sort=top$/);
    await page.getByRole("group", { name: "Sort posts" }).getByRole("link", { name: "New", exact: true }).click();
    await expect(page).toHaveURL(/\/home$/);
    await page.setViewportSize({ width: 360, height: 780 });
    await page.reload();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test("a post cannot be created without a title or category", async ({ page }) => {
    await page.goto("/posts/new");
    const publish = page.getByRole("button", { name: "Publish post" });
    // Publish stays off until the form is complete, and says what is missing.
    await expect(publish).toBeDisabled();
    await page.getByLabel("Title").fill("No category");
    await page.getByLabel("Details").fill("Body");
    await expect(publish).toBeDisabled();
    await expect(page.getByRole("status").filter({ hasText: "Still needed: a category" })).toBeAttached();
    await expect(page).toHaveURL(/\/posts\/new$/);
    await page.getByRole("group", { name: "Category" }).getByRole("button", { name: "General" }).click();
    await expect(publish).toBeEnabled();
  });

  test("a student comments on a post and replies to the comment", async ({ page }) => {
    await page.goto("/home");
    await page.getByRole("link", { name: title, exact: true }).click();

    const comments = page.getByRole("region", { name: /Comments/ });
    await expect(comments).toContainText("No comments yet");

    await comments.getByLabel("Write a comment").fill("Try the third floor of the library.");
    await comments.getByRole("button", { name: "Comment", exact: true }).click();
    await expect(comments.getByText("Try the third floor of the library.")).toBeVisible();
    await expect(comments.getByRole("heading", { name: "Comments (1)" })).toBeVisible();

    await comments.getByRole("button", { name: "Reply" }).click();
    await comments.getByLabel("Write a reply").fill("Thanks, that helped!");
    await comments.getByRole("button", { name: "Reply", exact: true }).last().click();
    await expect(comments.getByText("Thanks, that helped!")).toBeVisible();
    await expect(comments.getByRole("heading", { name: "Comments (2)" })).toBeVisible();

    // Replies are one level deep: only the top-level comment offers Reply.
    await expect(comments.getByRole("button", { name: "Reply", exact: true })).toHaveCount(1);
  });

  test("an empty comment is not submitted", async ({ page }) => {
    await page.goto("/home");
    await page.getByRole("link", { name: title, exact: true }).click();
    const comments = page.getByRole("region", { name: /Comments/ });
    await expect(comments.getByRole("button", { name: "Comment", exact: true })).toBeDisabled();
    await comments.getByLabel("Write a comment").fill("   ");
    await expect(comments.getByRole("button", { name: "Comment", exact: true })).toBeDisabled();
  });

  test("a student upvotes and removes the upvote", async ({ page }) => {
    await page.goto("/home");
    await page.getByRole("link", { name: title, exact: true }).click();

    // The icon buttons say the count in their name and the state with aria-pressed.
    await page.getByRole("button", { name: "Upvote 0" }).click();
    await expect(page.getByRole("button", { name: "Upvote 1" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: "Upvote 1" })).toBeEnabled();

    await page.goto("/home");
    await expect(page.getByRole("article").filter({ hasText: title }).getByRole("button", { name: /, 1 votes?$/ })).toBeVisible();

    await page.getByRole("link", { name: title, exact: true }).click();
    await page.getByRole("button", { name: "Upvote 1" }).click();
    await expect(page.getByRole("button", { name: "Upvote 0" })).toHaveAttribute("aria-pressed", "false");
  });

  test("a student saves a post, finds it on the Saved page and unsaves it", async ({ page }) => {
    await page.goto("/saved");
    await expect(page.getByText("You haven't saved any posts yet.")).toBeVisible();

    await page.goto("/home");
    await page.getByRole("link", { name: title, exact: true }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("button", { name: "Saved", exact: true })).toHaveAttribute("aria-pressed", "true");
    // The button flips at once; it is enabled again only when the server has answered.
    await expect(page.getByRole("button", { name: "Saved", exact: true })).toBeEnabled();

    // The feed shows saved posts under its Pinned chip; the Saved page lists them with their actions.
    await page.goto("/home");
    await page.getByRole("navigation", { name: "Filter posts" }).getByRole("link", { name: "Pinned", exact: true }).click();
    await expect(page.getByRole("article").filter({ hasText: title })).toBeVisible();
    await page.goto("/saved");
    await expect(page).toHaveURL(/\/saved$/);
    await expect(page.getByRole("heading", { name: "Saved posts" })).toBeVisible();
    await page.getByRole("link", { name: title, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible({ timeout: 20_000 });

    await page.getByRole("button", { name: "Saved", exact: true }).click();
    await expect(page.getByRole("button", { name: "Save", exact: true })).toBeEnabled();
    await page.goto("/saved");
    await expect(page.getByText("You haven't saved any posts yet.")).toBeVisible();
  });

  test("another student messages the author straight from the feed and Saved, but not on their own card", async ({ page, browser }) => {
    // SCRUM-305: every post list has Message, hidden on your own posts.
    await page.goto("/home");
    await expect(page.getByRole("article").filter({ hasText: title }).getByRole("button", { name: /^Message/ })).toHaveCount(0);

    const reader = await browser.newPage();
    await reader.goto("/login");
    await reader.getByLabel("University email", { exact: true }).fill("skillswap-dana@mail.aub.edu");
    await reader.getByLabel("Password", { exact: true }).fill("test-verified-password");
    await reader.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(reader).toHaveURL(/\/home$/, { timeout: 20_000 });

    const card = reader.getByRole("article").filter({ hasText: title });
    await expect(card.getByRole("button", { name: /^Message / })).toBeVisible();

    await card.getByRole("link", { name: title, exact: true }).click();
    await reader.getByRole("button", { name: "Save", exact: true }).click();
    await expect(reader.getByRole("button", { name: "Saved", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(reader.getByRole("button", { name: "Saved", exact: true })).toBeEnabled();
    await reader.goto("/saved");
    await expect(reader.getByRole("listitem").filter({ hasText: title }).getByRole("button", { name: /^Message / })).toBeVisible();
    await reader.close();
  });

  test("a post that does not exist shows not found", async ({ page }) => {
    const response = await page.goto("/posts/00000000-0000-4000-8000-0000000000ff");
    expect(response?.status()).toBe(404);
  });

  test("the post page stays inside a phone viewport", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/home");
    await page.getByRole("link", { name: title, exact: true }).click();
    await expect(page.getByRole("region", { name: /Comments/ })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});

// SCRUM-296: discussion polish. Appended last so the shared fixture is in the
// state the tests above leave it (no saved posts), and each test here restores it.
test.describe("discussion polish", { tag: "@critical" }, () => {
  const title = "E2E polish: tips for the first week";

  test.beforeEach(async ({ page }) => {
    await logIn(page);
  });

  test("a reply box takes focus, and Cancel gives it back to Reply", async ({ page }) => {
    await createPost(page, title, "Share what helped you most in week one.");
    const comments = page.getByRole("region", { name: /Comments/ });
    await comments.getByLabel("Write a comment").fill("Visit the writing center early.");
    await comments.getByRole("button", { name: "Comment", exact: true }).click();
    await expect(comments.getByText("Visit the writing center early.")).toBeVisible();

    await comments.getByRole("button", { name: "Reply", exact: true }).click();
    await expect(comments.getByLabel("Write a reply")).toBeFocused();

    await comments.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(comments.getByRole("button", { name: "Reply", exact: true })).toBeFocused();
  });

  test("Ctrl+Enter posts a reply and the box closes", async ({ page }) => {
    await page.goto("/home");
    await page.getByRole("link", { name: title, exact: true }).click();
    const comments = page.getByRole("region", { name: /Comments/ });

    await comments.getByRole("button", { name: "Reply", exact: true }).click();
    await comments.getByLabel("Write a reply").fill("Seconded, they are great.");
    await comments.getByLabel("Write a reply").press("Control+Enter");
    await expect(comments.getByText("Seconded, they are great.")).toBeVisible();
    await expect(comments.getByLabel("Write a reply")).toHaveCount(0);
  });

  test("the character count appears only near the limit", async ({ page }) => {
    await page.goto("/home");
    await page.getByRole("link", { name: title, exact: true }).click();
    const box = page.getByRole("region", { name: /Comments/ }).getByLabel("Write a comment");

    await box.fill("short");
    await expect(page.getByText(/^\d+\/2000$/)).toHaveCount(0);
    await box.fill("a".repeat(1850));
    await expect(page.getByText("1850/2000")).toBeVisible();
  });

  test("the Saved page lets a student remove a post and points an empty list back to the feed", async ({ page }) => {
    await page.goto("/home");
    await page.getByRole("link", { name: title, exact: true }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("button", { name: "Saved", exact: true })).toBeEnabled();

    await page.goto("/saved");
    const item = page.getByRole("listitem").filter({ hasText: title });
    await expect(item).toBeVisible();
    await item.getByRole("button", { name: "Remove from saved", exact: true }).click();

    await expect(page.getByText("You haven't saved any posts yet.")).toBeVisible();
    await page.getByRole("link", { name: "Browse the feed", exact: true }).click();
    await expect(page).toHaveURL(/\/home$/);
  });

  test("vote, save and reply controls are touch-sized on a 360px phone", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/home");
    await page.getByRole("link", { name: title, exact: true }).click();
    await expect(page.getByRole("region", { name: /Comments/ })).toBeVisible();

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    for (const name of [/Upvote/, "Save", "Reply"]) {
      const target = page.getByRole("button", { name, ...(typeof name === "string" ? { exact: true } : {}) }).first();
      const box = await target.boundingBox();
      expect(box?.height, String(name)).toBeGreaterThanOrEqual(44);
    }
  });
});
