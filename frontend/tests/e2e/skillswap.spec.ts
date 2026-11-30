import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";

// SP2-53..55 against the mocked Supabase (mock-skillswap.mjs), with SCRUM-305's
// polish: the match reason and its <mark>, the poster's public preview,
// notices after create, edit and delete, safe links, empty and no-results
// states, a keyboard-only run, a 360px run, and saves that fail without
// losing what was typed. Screenshots of the board, a post, the form and the
// empty states are attached at desktop, tablet and 360px.
const sami = { email: "skillswap-sami@mail.aub.edu", id: "00000000-0000-4000-8000-00000000000c", name: "Sami Haddad" };
const dana = { email: "skillswap-dana@mail.aub.edu", id: "00000000-0000-4000-8000-00000000000d" };
const MOCK = "http://127.0.0.1:3101";

const VIEWPORTS = [
  { name: "desktop-1280", width: 1280, height: 900 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "phone-360", width: 360, height: 800 },
] as const;

// The tests share the SkillSwap mock and build on each other's posts.
test.describe.configure({ mode: "serial", timeout: 120_000 });

async function logIn(page: Page, email: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("University email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("test-verified-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  // The first visit to /home compiles it in dev, which can outlast 5s.
  await expect(page).toHaveURL(/\/home$/, { timeout: 30_000 });
}

async function attach(testInfo: TestInfo, page: Page, name: string) {
  await testInfo.attach(name, { body: await page.screenshot({ fullPage: true, animations: "disabled" }), contentType: "image/png" });
}

/** No sideways scrolling, measured as sprint5-polish.spec.ts does. */
async function expectFits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}

/** The page at each width: fits, and is attached as name-<width>. */
async function atEveryWidth(page: Page, testInfo: TestInfo, name: string) {
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await expectFits(page);
    await attach(testInfo, page, `${name}-${viewport.name}`);
  }
  await page.setViewportSize(VIEWPORTS[0]);
}

async function tabTo(page: Page, target: Locator, max = 20) {
  for (let i = 0; i < max && !(await target.evaluate((element) => element === document.activeElement)); i++) {
    await page.keyboard.press("Tab");
  }
  await expect(target).toBeFocused();
}

/** The live region's words (the visible copy is hidden from screen readers). */
const announced = (page: Page, text: string | RegExp) => page.getByRole("status").filter({ hasText: text });
const card = (page: Page, text: string) => page.getByRole("article").filter({ hasText: text });

let postPath = "";

test.beforeAll(async ({ request }) => {
  await request.post(`${MOCK}/test/skillswap/reset`);
});

test("an empty board invites the first post", async ({ page }, testInfo) => {
  await logIn(page, dana.email);
  await page.goto("/skillswap");

  await expect(page.getByRole("heading", { level: 2, name: "No skill swaps yet" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Post the first one" })).toHaveAttribute("href", "/skillswap/new");
  await expect(page.getByLabel("Search", { exact: true })).toBeVisible();
  await atEveryWidth(page, testInfo, "board-empty");
});

test("a student offers a skill swap; another finds it by the match reason, opens the poster's profile and messages them", async ({ browser }, testInfo) => {
  const author = await browser.newPage();
  await logIn(author, sami.email);

  await test.step("the form says what to fix, moves focus there, and the post is confirmed", async () => {
    await author.goto("/skillswap/new");
    await atEveryWidth(author, testInfo, "form");

    await author.getByRole("button", { name: "Post skill swap" }).click();
    await expect(author.getByText("Tell students what you can teach.")).toBeVisible();
    await expect(author.getByLabel("I can teach")).toBeFocused();
    await expect(author.getByLabel("I can teach")).toHaveAccessibleDescription(/Tell students what you can teach\./);
    await attach(testInfo, author, "form-errors-desktop-1280");

    await author.getByLabel("I can teach").fill("Python for CMPS 200");
    await author.getByLabel("I want to learn").fill("Conversational French");
    await author.getByLabel("In person").check();
    await author.getByLabel(/Availability/).fill("Weekday evenings");
    await author
      .getByLabel(/Extra details/)
      .fill("Notes: https://www.notion.so/sami/python-notes. Or email sami@mail.aub.edu, 70 123 456.");
    await author.getByRole("button", { name: "Post skill swap" }).click();

    // The notice is said, then taken out of the URL.
    await expect(announced(author, "Skill swap posted.")).toBeVisible({ timeout: 20_000 });
    await expect(author).toHaveURL(/\/posts\/[0-9a-f-]{36}$/);
    postPath = new URL(author.url()).pathname;

    const swap = author.getByRole("region", { name: "Skill swap" });
    await expect(swap).toContainText("Python for CMPS 200");
    await expect(swap).toContainText("In person");
    // Your own post: Edit and Delete, no Message and no Report.
    await expect(author.getByRole("button", { name: /^Message / })).toHaveCount(0);
    await expect(author.getByRole("button", { name: "Report post" })).toHaveCount(0);
    // They sit in the post options menu of the redesigned card.
    await author.getByRole("button", { name: /^Post options/ }).click();
    await expect(author.getByRole("link", { name: "Edit swap" })).toHaveAttribute("href", `/skillswap${postPath.replace("/posts", "")}/edit`);
    await expect(author.getByRole("button", { name: "Delete swap" })).toBeVisible();
  });

  const reader = await browser.newPage();
  await logIn(reader, dana.email);

  await test.step("the search marks what matched, says why the card fits and announces the count", async () => {
    await reader.goto("/skillswap");
    const search = reader.getByLabel("Search", { exact: true });
    await search.fill("python");
    await search.press("Enter");
    await expect(reader).toHaveURL(/q=python/);
    await expect(announced(reader, "1 skill swap where someone can teach “python”.")).toHaveCount(1);
    // The search box keeps focus while the results load.
    await expect(search).toBeFocused();

    const swap = card(reader, "Python for CMPS 200");
    await expect(swap.getByRole("definition").first()).toHaveText("Python for CMPS 200");
    await expect(swap.locator("dt")).toHaveText(["Offers", "Wants"]);
    await expect(swap.locator("mark")).toHaveText(["Python"]);
    // The poster's public profile in brief: major, class year, three interests.
    await expect(swap).toContainText("Computer Science · Class of 2027");
    await expect(swap.getByRole("list", { name: `${sami.name}'s interests` }).getByRole("listitem")).toHaveText(["Python", "Chess", "Oud"]);
    // Message straight from the card, without opening the post.
    await expect(swap.getByRole("button", { name: `Message ${sami.name}`, exact: true })).toBeVisible();
    await atEveryWidth(reader, testInfo, "board-results");
  });

  await test.step("no results offers to clear the search or post the request", async () => {
    await reader.getByLabel("Who wants to learn").check();
    await expect(reader).toHaveURL(/in=learn/);
    await expect(reader.getByRole("heading", { level: 2, name: "No matches for “python”" })).toBeVisible();
    await expect(announced(reader, "No skill swaps where someone wants to learn “python”.")).toHaveCount(1);
    await expect(reader.getByRole("link", { name: "Offer to teach “python”" })).toHaveAttribute("href", "/skillswap/new?teach=python");
    await atEveryWidth(reader, testInfo, "board-no-results");

    await reader.getByLabel("Search", { exact: true }).fill("calculus");
    await reader.getByLabel("Who can teach").check();
    await expect(reader).toHaveURL(/q=calculus/);
    await reader.getByRole("link", { name: "Post that you want to learn “calculus”" }).click();
    await expect(reader).toHaveURL(/\/skillswap\/new\?learn=calculus$/);
    await expect(reader.getByLabel("I want to learn")).toHaveValue("calculus");

    await reader.goto("/skillswap?q=calculus");
    await reader.getByRole("link", { name: "Clear search" }).click();
    await expect(reader).toHaveURL(/\/skillswap$/);
    await expect(reader.getByLabel("Search", { exact: true })).toHaveValue("");
    await expect(card(reader, "Python for CMPS 200")).toBeVisible();
  });

  await test.step("the post shows the poster's preview, safe links and Report", async () => {
    await reader.getByRole("link", { name: `View skill swap from ${sami.name}` }).click();
    await expect(reader).toHaveURL(new RegExp(`${postPath}$`), { timeout: 20_000 });

    await expect(reader.getByRole("main")).toContainText("Computer Science · Class of 2027");
    const swap = reader.getByRole("region", { name: "Skill swap" });
    const link = swap.getByRole("link", { name: "notion.so (opens in a new tab)" });
    await expect(link).toHaveAttribute("href", "https://www.notion.so/sami/python-notes");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer nofollow");
    await expect(link).toHaveAttribute("target", "_blank");
    // Email addresses and phone numbers stay text: contact goes through messages.
    await expect(swap).toContainText("sami@mail.aub.edu, 70 123 456.");
    await expect(reader.getByRole("main").locator('a[href^="mailto:"], a[href^="tel:"]')).toHaveCount(0);
    await expect(reader.getByRole("button", { name: "Report post" })).toBeVisible();
    // One "Message <name>" per page (SCRUM-304), in the post's header.
    await expect(reader.getByRole("button", { name: /^Message / })).toHaveCount(1);
    await expect(reader.getByRole("link", { name: "Edit post" })).toHaveCount(0);
    await atEveryWidth(reader, testInfo, "details");
  });

  await test.step("Message on the card goes straight to the conversation", async () => {
    await reader.goto("/skillswap?q=python");
    await card(reader, "Python for CMPS 200").getByRole("button", { name: `Message ${sami.name}`, exact: true }).click();
    await expect(reader).toHaveURL(/\/messages\/[0-9a-f-]{36}$/, { timeout: 20_000 });
    await expect(reader.getByRole("heading", { level: 1, name: sami.name })).toBeVisible();
  });

  await test.step("the poster's profile, then Message shows that it is opening and lands in the conversation", async () => {
    await reader.goto("/skillswap?q=python");
    await card(reader, "Python for CMPS 200").getByRole("link", { name: sami.name, exact: true }).click();
    await expect(reader).toHaveURL(new RegExp(`/profile/${sami.id}$`), { timeout: 20_000 });
    await expect(reader.getByRole("heading", { level: 1, name: sami.name })).toBeVisible();

    // Hold the request a moment so the sending state can be seen.
    await reader.route(`**/profile/${sami.id}`, async (route) => {
      if (route.request().method() === "POST") await new Promise((resolve) => setTimeout(resolve, 1_000));
      await route.fallback();
    });
    await reader.getByRole("button", { name: `Message ${sami.name}`, exact: true }).click();
    await expect(reader.getByRole("button", { name: `Opening conversation with ${sami.name}…` })).toBeDisabled();
    await expect(reader).toHaveURL(/\/messages\/[0-9a-f-]{36}$/, { timeout: 20_000 });
    await expect(reader.getByRole("heading", { level: 1, name: sami.name })).toBeVisible();
    await reader.unrouteAll();
  });
});

test("keyboard only: search, switch boxes, open a swap and message its poster", async ({ page }, testInfo) => {
  await logIn(page, dana.email);
  await page.goto("/skillswap");

  const search = page.getByLabel("Search", { exact: true });
  await page.locator("body").focus();
  await tabTo(page, search, 40);
  await page.keyboard.type("python");
  await page.keyboard.press("Enter");
  await expect(announced(page, "1 skill swap where someone can teach “python”.")).toHaveCount(1);
  await expect(search).toBeFocused();

  // Into the radio group; the arrow keys pick the other box, which searches at once.
  const teach = page.getByLabel("Who can teach");
  await tabTo(page, teach, 4);
  await page.keyboard.press("ArrowRight");
  await expect(page.getByLabel("Who wants to learn")).toBeFocused();
  await expect(announced(page, "No skill swaps where someone wants to learn “python”.")).toHaveCount(1);
  await page.keyboard.press("ArrowLeft");
  await expect(teach).toBeFocused();
  await expect(announced(page, "1 skill swap where someone can teach “python”.")).toHaveCount(1);
  await attach(testInfo, page, "keyboard-board-desktop-1280");

  const view = page.getByRole("link", { name: `View skill swap from ${sami.name}` });
  await tabTo(page, view, 10);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`${postPath}$`), { timeout: 20_000 });

  const message = page.getByRole("button", { name: `Message ${sami.name}`, exact: true });
  await page.locator("body").focus();
  await tabTo(page, message, 40);
  await attach(testInfo, page, "keyboard-details-desktop-1280");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/messages\/[0-9a-f-]{36}$/, { timeout: 20_000 });
});

test("only the author edits or deletes a skill swap, and each is confirmed", async ({ browser }, testInfo) => {
  const id = postPath.replace("/posts/", "");

  await test.step("another student gets a real 404 and no Edit or Delete", async () => {
    const other = await browser.newPage();
    await logIn(other, dana.email);
    expect((await other.goto(`/skillswap/${id}/edit`))?.status()).toBe(404);
    await expect(other.getByRole("heading", { name: "This skill swap isn't available" })).toBeVisible();
    expect((await other.goto(`/posts/${id}/edit`))?.status()).toBe(404);

    await other.goto(postPath);
    await expect(other.getByRole("region", { name: "Skill swap" })).toBeVisible();
    await expect(other.getByRole("link", { name: "Edit post" })).toHaveCount(0);
    await expect(other.getByRole("button", { name: "Delete post" })).toHaveCount(0);

    await other.goto("/skillswap");
    await expect(card(other, "Python for CMPS 200").getByRole("link", { name: "Edit your skill swap" })).toHaveCount(0);
    await other.close();
  });

  const page = await browser.newPage();
  await logIn(page, sami.email);

  await test.step("the author edits from the board and sees Changes saved", async () => {
    await page.goto("/skillswap");
    const mine = card(page, "Python for CMPS 200");
    await expect(mine.getByRole("link", { name: `${sami.name} (you)` })).toBeVisible();
    await expect(mine.getByRole("button", { name: /^Message/ })).toHaveCount(0);
    await mine.getByRole("link", { name: "Edit your skill swap" }).click();
    await expect(page).toHaveURL(new RegExp(`/skillswap/${id}/edit$`), { timeout: 20_000 });
    await expect(page.getByLabel("I can teach")).toHaveValue("Python for CMPS 200");
    await atEveryWidth(page, testInfo, "form-edit");

    await page.getByLabel("I want to learn").fill("Conversational French and Arabic calligraphy");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(announced(page, "Changes saved.")).toBeVisible({ timeout: 20_000 });
    await expect(page).toHaveURL(new RegExp(`${postPath}$`));
    await expect(page.getByRole("region", { name: "Skill swap" })).toContainText("Arabic calligraphy");
  });

  await test.step("delete asks first, Keep swap keeps it, and the board confirms the deletion", async () => {
    // Delete lives in the card's options menu and asks inline.
    const openMenu = () => page.getByRole("button", { name: /^Post options/ }).click();
    const confirm = page.getByRole("alert").filter({ hasText: "Delete this skill swap?" });
    await openMenu();
    await page.getByRole("button", { name: "Delete swap" }).click();
    await expect(confirm).toBeVisible();
    await attach(testInfo, page, "delete-confirm-desktop-1280");
    await confirm.getByRole("button", { name: "Keep swap" }).click();
    await expect(confirm).toHaveCount(0);

    await openMenu();
    await page.getByRole("button", { name: "Delete swap" }).click();
    await confirm.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(announced(page, "Skill swap deleted.")).toBeVisible({ timeout: 20_000 });
    await expect(page).toHaveURL(/\/skillswap$/);
    await expect(page.getByRole("heading", { level: 2, name: "No skill swaps yet" })).toBeVisible();
    await attach(testInfo, page, "board-after-delete-desktop-1280");

    // Gone for its author too, not shown as if it were live.
    expect((await page.goto(postPath))?.status()).toBe(404);
  });
});

test("no Message button for a suspended student, and a missing post is a real 404", async ({ page }) => {
  await logIn(page, dana.email);

  await page.goto("/profile/00000000-0000-4000-8000-0000000000f9");
  await expect(page.getByRole("heading", { level: 1, name: "Rana Saab" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Message/ })).toHaveCount(0);

  await page.goto(`/profile/${sami.id}`);
  await expect(page.getByRole("button", { name: `Message ${sami.name}`, exact: true })).toBeVisible();

  // The post page's loading screen doesn't turn a missing post into a 200.
  expect((await page.goto("/posts/00000000-0000-4000-8000-00000000dead"))?.status()).toBe(404);
});

test("the form keeps what was typed when a save is refused, fails or can't be sent", async ({ page, request }, testInfo) => {
  await logIn(page, dana.email);
  await page.goto("/skillswap/new");

  async function fill(teach: string) {
    await page.getByLabel("I can teach").fill(teach);
    await page.getByLabel("I want to learn").fill("Conversational French");
    await page.getByLabel("Online", { exact: true }).check();
  }

  async function expectKept(teach: string) {
    await expect(page).toHaveURL(/\/skillswap\/new$/);
    await expect(page.getByLabel("I can teach")).toHaveValue(teach);
    await expect(page.getByLabel("I want to learn")).toHaveValue("Conversational French");
    await expect(page.getByLabel("Online", { exact: true })).toBeChecked();
  }

  await test.step("the post restrictions refuse it", async () => {
    await fill("Fixing stupid Python bugs");
    await page.getByRole("button", { name: "Post skill swap" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "This content violates the community language guidelines." })).toBeVisible();
    await expectKept("Fixing stupid Python bugs");
  });

  await test.step("the database fails once", async () => {
    await request.post(`${MOCK}/test/skillswap/fail-next?user=${dana.id}`);
    await fill("Excel formulas");
    await page.getByRole("button", { name: "Post skill swap" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "We couldn't post your skill swap. Please try again." })).toBeVisible();
    await expectKept("Excel formulas");
  });

  await test.step("the connection drops", async () => {
    await page.route("**/skillswap/new", (route) => (route.request().method() === "POST" ? route.abort() : route.fallback()));
    await page.getByRole("button", { name: "Post skill swap" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "We couldn't reach CampusConnect. Check your connection and try again." })).toBeVisible();
    await expectKept("Excel formulas");
    await attach(testInfo, page, "form-unreachable-desktop-1280");
    await page.unrouteAll();
  });
});

test("at 360px: the form, the board and a post fit, and their controls are 44px", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await logIn(page, dana.email);

  async function expectTargets(locators: Locator[]) {
    for (const locator of locators) {
      const box = await locator.boundingBox();
      expect(box?.height, await locator.evaluate((element) => element.outerHTML.slice(0, 80))).toBeGreaterThanOrEqual(44);
    }
  }

  await page.goto("/skillswap/new");
  await expectFits(page);
  await expectTargets([
    page.getByRole("button", { name: "Post skill swap" }),
    page.getByRole("link", { name: "Cancel" }),
    page.locator("label").filter({ has: page.getByLabel("In person") }),
  ]);
  await page.getByLabel("I can teach").fill("Organic chemistry mechanisms, Supercalifragilisticexpialidocious-length-words");
  await page.getByLabel("I want to learn").fill("Python, see https://docs.python.org/3/tutorial/index.html");
  await page.getByRole("button", { name: "Post skill swap" }).click();
  await expect(announced(page, "Skill swap posted.")).toBeVisible({ timeout: 20_000 });
  await expectFits(page);
  await attach(testInfo, page, "details-own-phone-360");

  await page.goto("/skillswap?q=python&in=learn");
  const mine = card(page, "Organic chemistry");
  // The address is a link by its domain; only the words around it are marked.
  await expect(mine.locator("mark")).toHaveText(["Python"]);
  await expectFits(page);
  await expectTargets([
    page.getByLabel("Search", { exact: true }),
    page.getByRole("button", { name: "Search", exact: true }),
    page.locator("label").filter({ has: page.getByLabel("Who can teach") }),
    page.getByRole("link", { name: "Offer a skill swap" }),
    mine.getByRole("link", { name: /\(you\)$/ }),
    mine.getByRole("link", { name: /^View skill swap/ }),
    mine.getByRole("link", { name: "Edit your skill swap" }),
  ]);
  await attach(testInfo, page, "board-own-phone-360");
});
