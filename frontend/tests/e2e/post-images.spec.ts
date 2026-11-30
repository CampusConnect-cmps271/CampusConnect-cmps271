import { randomBytes } from "node:crypto";
import { expect, test, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { solidPng } from "./test-image";

// Post images: up to 10 per post. The browser shrinks each photo, drops what
// it carries besides the pixels and makes a thumbnail, and uploads them as
// they are picked; the server stores them in the private "post-images" bucket
// (mock-storage.mjs). They show on the post (one whole, several as a grid of
// thumbnails) and as a thumbnail with a count in the feed. Each test signs in
// new authors (posts-<8 hex>@mail.aub.edu), so reruns never meet the posting
// rate limit.
test.describe.configure({ timeout: 120_000 });

const MOCK = "http://127.0.0.1:3101";
const LOCATION = "GPS 33.9006N 35.4807E";
const uniqueTitle = (what: string) => `${what} ${randomBytes(3).toString("hex")}`;

/** A new student, and the folder mock-supabase.mjs's id for them puts their images in. */
function freshStudent() {
  const hex = randomBytes(4).toString("hex");
  return { email: `posts-${hex}@mail.aub.edu`, folder: `00000000-0000-4000-9000-0000${hex}/` };
}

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
  await page.getByRole("group", { name: "Category" }).getByRole("button", { name: "General" }).click();
  await page.getByLabel("Details").fill("Notes from today's review session.");
}

const imagesInput = (page: Page) => page.getByLabel("Images (optional, up to 10)", { exact: true });
const png = (name: string, width: number, height: number, rgb: [number, number, number], note?: string) => ({
  name,
  mimeType: "image/png",
  buffer: solidPng(width, height, rgb, note),
});

async function publish(page: Page) {
  // Waits for the uploads: the button says "Uploading images..." until they are done.
  await page.getByRole("button", { name: "Publish post" }).click({ timeout: 30_000 });
  await expect(page).toHaveURL(/\/posts\/[0-9a-f-]{36}$/, { timeout: 20_000 });
}

/** The image's size as the browser decoded it; fails if it didn't load. */
async function loadedSize(image: Locator) {
  await expect(image).toBeVisible({ timeout: 20_000 });
  await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0), { timeout: 20_000 }).toBe(true);
  return image.evaluate((element: HTMLImageElement) => ({ width: element.naturalWidth, height: element.naturalHeight }));
}

async function storedIn(request: APIRequestContext, folder: string) {
  const names = (await (await request.get(`${MOCK}/test/storage/objects`)).json()) as string[];
  return names.filter((name) => name.startsWith(folder));
}

test("a student posts several photos, shrunk and without their hidden details, shown as a grid and in the feed", { tag: "@critical" }, async ({ page }) => {
  const title = uniqueTitle("Review session whiteboards");
  const author = freshStudent();
  await logIn(page, author.email);

  await test.step("picking photos shows each, uploading while the student writes", async () => {
    await fillPost(page, title);
    await imagesInput(page).setInputFiles([
      png("whiteboard.png", 3200, 2400, [40, 120, 200], LOCATION),
      png("notes.png", 800, 600, [200, 120, 40]),
      png("room.png", 600, 800, [40, 160, 80]),
    ]);
    for (const n of [1, 2, 3]) await expect(page.getByRole("img", { name: `Image ${n}`, exact: true })).toBeVisible({ timeout: 20_000 });
    await publish(page);
  });

  const postPath = new URL(page.url()).pathname;
  const tiles = page.getByRole("article").getByRole("link", { name: /^Image \d of 3/ });

  await test.step("the post shows a grid of small thumbnails, each opening the full image: 1600 px JPEG, details gone", async () => {
    await expect(tiles).toHaveCount(3);
    const thumbnail = await loadedSize(tiles.first().getByRole("img"));
    expect(thumbnail).toEqual({ width: 640, height: 480 });

    const full = await page.request.get((await tiles.first().getAttribute("href"))!);
    const bytes = await full.body();
    expect([...bytes.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
    expect(bytes.includes(Buffer.from(LOCATION, "latin1"))).toBe(false);
    expect(await tiles.first().getAttribute("target")).toBe("_blank");
  });

  await test.step("the feed shows the first thumbnail with how many more there are, opening the post", async () => {
    await page.goto("/home");
    const card = page.getByRole("article").filter({ has: page.getByRole("link", { name: title, exact: true }) });
    await loadedSize(card.locator("img"));
    await expect(card.getByText("+2", { exact: true })).toBeVisible();
    await card.locator("img").click();
    await expect(page).toHaveURL(new RegExp(`${postPath}$`), { timeout: 20_000 });
  });

  await test.step("another student sees them too", async () => {
    await logIn(page, freshStudent().email);
    await page.goto(postPath);
    await expect(tiles).toHaveCount(3);
    await loadedSize(tiles.last().getByRole("img"));
  });
});

test("a removed image is deleted, a file that isn't one is refused, and one image shows whole", async ({ page, request }) => {
  const title = uniqueTitle("Changed my mind");
  const author = freshStudent();
  await logIn(page, author.email);
  await fillPost(page, title);

  await imagesInput(page).setInputFiles({ name: "notes.png", mimeType: "image/png", buffer: Buffer.from("not really a picture") });
  await expect(page.getByRole("alert").filter({ hasText: "can't be used" })).toHaveText("That image can't be used. Choose a JPEG, PNG or WebP photo.");

  await imagesInput(page).setInputFiles([png("red.png", 400, 300, [200, 30, 30]), png("blue.png", 400, 300, [30, 30, 200])]);
  await expect(page.getByRole("button", { name: "Publish post" })).toBeEnabled({ timeout: 30_000 });
  expect(await storedIn(request, author.folder)).toHaveLength(4);

  await page.getByRole("button", { name: "Remove image 1" }).click();
  await expect(page.getByRole("img", { name: "Image 2", exact: true })).toHaveCount(0);
  await expect(imagesInput(page)).toBeFocused();
  // The removed image and its thumbnail are deleted.
  await expect.poll(() => storedIn(request, author.folder), { timeout: 10_000 }).toHaveLength(2);

  await publish(page);
  const image = page.getByRole("article").getByRole("img", { name: "Image shared with this post" });
  expect(await loadedSize(image)).toEqual({ width: 400, height: 300 });
});

test("a post takes up to 10 images", async ({ page }) => {
  await logIn(page, freshStudent().email);
  await fillPost(page, uniqueTitle("Club fair stalls"));
  await imagesInput(page).setInputFiles(
    Array.from({ length: 11 }, (_, i) => png(`stall-${i}.png`, 120, 90, [20 * i, 100, 150])),
  );
  await expect(page.getByRole("alert").filter({ hasText: "up to 10" })).toHaveText("A post can have up to 10 images.");
  await expect(page.getByRole("button", { name: /^Remove image \d+$/ })).toHaveCount(10);
  await expect(imagesInput(page)).toBeDisabled();
  await publish(page);
  await expect(page.getByRole("article").getByRole("link", { name: /^Image \d+ of 10/ })).toHaveCount(10);
});
