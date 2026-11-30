import { randomBytes } from "node:crypto";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { solidPng } from "./test-image";

// A post with an image: the browser shrinks the photo and drops what it
// carries besides the pixels, the server stores it in the private
// "post-images" bucket (mock-storage.mjs), and it shows on the post's page and
// as a thumbnail in the feed, to its author and to other students. Each test
// signs in new authors (posts-<8 hex>@mail.aub.edu), so reruns never meet the
// posting rate limit.
test.describe.configure({ timeout: 120_000 });

const MOCK = "http://127.0.0.1:3101";
const freshStudent = () => `posts-${randomBytes(4).toString("hex")}@mail.aub.edu`;
const uniqueTitle = (what: string) => `${what} ${randomBytes(3).toString("hex")}`;
const LOCATION = "GPS 33.9006N 35.4807E";

async function logIn(page: Page, email: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("University email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("test-verified-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/(home|profile)$/, { timeout: 30_000 });
}

async function fillPost(page: Page, title: string) {
  await page.goto("/posts/new");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Category").selectOption("General");
  await page.getByLabel("Content").fill("Notes from today's review session.");
}

const imageInput = (page: Page) => page.getByLabel("Image (optional)", { exact: true });

/** The image's size as the browser decoded it; fails if it didn't load. */
async function loadedSize(image: Locator) {
  await expect(image).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0), { timeout: 20_000 }).toBe(true);
  return image.evaluate((element: HTMLImageElement) => ({ width: element.naturalWidth, height: element.naturalHeight }));
}

test("a student posts a photo, and it shows shrunk and without its hidden details on the post and in the feed", { tag: "@critical" }, async ({ page }) => {
  const title = uniqueTitle("Review session whiteboard");
  const description = "A whiteboard with the review plan";
  await logIn(page, freshStudent());

  await test.step("picking a photo shows a preview and a place to describe it", async () => {
    await fillPost(page, title);
    await imageInput(page).setInputFiles({ name: "whiteboard.png", mimeType: "image/png", buffer: solidPng(3200, 2400, [40, 120, 200], LOCATION) });
    await expect(page.getByRole("img", { name: "Your image" })).toBeVisible({ timeout: 20_000 });
    await page.getByLabel("Describe the image (optional)").fill(description);
    await page.getByRole("button", { name: "Create post" }).click();
    await expect(page).toHaveURL(/\/posts\/[0-9a-f-]{36}$/, { timeout: 20_000 });
  });

  const postPath = new URL(page.url()).pathname;
  const image = page.getByRole("article").getByRole("img", { name: description });

  await test.step("the post shows it, shrunk to 1600 px, as a JPEG that kept none of the photo's details", async () => {
    expect(await loadedSize(image)).toEqual({ width: 1600, height: 1200 });
    const stored = await page.request.get((await image.getAttribute("src"))!);
    const bytes = await stored.body();
    expect([...bytes.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
    expect(bytes.includes(Buffer.from(LOCATION, "latin1"))).toBe(false);
  });

  await test.step("the feed shows it as a thumbnail that opens the post", async () => {
    await page.goto("/home");
    const card = page.getByRole("article").filter({ has: page.getByRole("link", { name: title, exact: true }) });
    const thumbnail = card.locator("img");
    await loadedSize(thumbnail);
    await thumbnail.click();
    await expect(page).toHaveURL(new RegExp(`${postPath}$`), { timeout: 20_000 });
  });

  await test.step("another student sees it too", async () => {
    await logIn(page, freshStudent());
    await page.goto(postPath);
    await loadedSize(image);
  });
});

test("a post can go without its image, and a file that isn't one is refused", async ({ page, request }) => {
  const title = uniqueTitle("Changed my mind");
  const email = freshStudent();
  // The id mock-supabase.mjs gives a posts-<hex> student, whose folder their uploads go in.
  const folder = `00000000-0000-4000-9000-0000${email.slice(6, 14)}/`;
  await logIn(page, email);
  await fillPost(page, title);

  await imageInput(page).setInputFiles({ name: "notes.png", mimeType: "image/png", buffer: Buffer.from("not really a picture") });
  await expect(page.getByRole("alert").filter({ hasText: "That image can't be used." })).toHaveText("That image can't be used. Choose a JPEG, PNG or WebP photo.");
  await expect(page.getByRole("img", { name: "Your image" })).toHaveCount(0);

  await imageInput(page).setInputFiles({ name: "red.png", mimeType: "image/png", buffer: solidPng(400, 300, [200, 30, 30]) });
  await expect(page.getByRole("img", { name: "Your image" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Remove image" }).click();
  await expect(page.getByRole("img", { name: "Your image" })).toHaveCount(0);
  await expect(imageInput(page)).toBeFocused();

  await page.getByRole("button", { name: "Create post" }).click();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("article").getByRole("img")).toHaveCount(0);
  // Nothing was uploaded for it.
  const stored = (await (await request.get(`${MOCK}/test/storage/objects`)).json()) as string[];
  expect(stored.filter((name) => name.startsWith(folder))).toEqual([]);
});
