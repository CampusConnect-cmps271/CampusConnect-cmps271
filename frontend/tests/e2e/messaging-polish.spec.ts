import { expect, test, type Page, type TestInfo } from "@playwright/test";

// SCRUM-304 evidence: the inbox, a conversation, the open bell, /notifications
// and the empty states at desktop, tablet and 360px; a keyboard-only run; and
// failed sends and mark-reads that keep the text and offer Try again.
// Screenshots are attached to the Playwright report. Runs against the mocked
// Supabase (mock-messaging.mjs, mock-notifications.mjs) with its own three
// students; Realtime is not mocked, so pages reload where a live update would arrive.

const hala = { email: "polish-hala@mail.aub.edu", id: "00000000-0000-4000-8000-0000000000e1", name: "Hala Mansour" };
const yara = { email: "polish-yara@mail.aub.edu", id: "00000000-0000-4000-8000-0000000000e2", name: "Yara Khoury" };
const ziad = { email: "polish-ziad@mail.aub.edu", id: "00000000-0000-4000-8000-0000000000e3" };
const MOCK = "http://127.0.0.1:3101";

const VIEWPORTS = [
  { name: "desktop-1280", width: 1280, height: 900 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "phone-360", width: 360, height: 800 },
] as const;

test.describe.configure({ mode: "serial", timeout: 120_000 });

async function logIn(page: Page, email: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("University email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("test-verified-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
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

const box = (page: Page, name: string) => page.getByLabel(`Message ${name}`, { exact: true });
const bell = (page: Page) => page.getByRole("banner").getByRole("button", { name: /^Notifications/ });

async function sendTo(page: Page, name: string, text: string) {
  await box(page, name).fill(text);
  await box(page, name).press("Control+Enter");
  await expect(page.getByRole("log").getByText(text)).toBeVisible();
  await expect(page.getByRole("log").getByText("Sending…")).toHaveCount(0);
}

let conversationPath = "";

test.beforeAll(async ({ request }) => {
  await request.post(`${MOCK}/test/messaging/reset?ids=${[hala.id, yara.id, ziad.id].join(",")}`);
});

test("empty states say what to do next, and an unavailable conversation is a 404", async ({ page }, testInfo) => {
  await logIn(page, ziad.email);

  await page.goto("/messages");
  // The redesigned welcome says who to message and how to find them.
  await expect(page.getByRole("heading", { name: "Say hi to someone" })).toBeVisible();
  await expect(page.getByText("Open a post, tap the author's name, then choose Message.", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: "Browse the feed" })).toHaveAttribute("href", "/home");
  await atEveryWidth(page, testInfo, "inbox-empty");

  await page.goto("/notifications");
  await expect(page.getByText("You're all caught up.")).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Find events" })).toHaveAttribute("href", "/events");
  await expect(page.getByRole("button", { name: "Mark all as read" })).toBeDisabled();
  await atEveryWidth(page, testInfo, "notifications-empty");

  const response = await page.goto("/messages/00000000-0000-4000-8000-0000000000ff");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "This conversation isn't available" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to inbox" })).toHaveAttribute("href", "/messages");
  await atEveryWidth(page, testInfo, "conversation-unavailable");
});

test("the inbox, a conversation, the bell and /notifications agree on what is unread", async ({ page }, testInfo) => {
  await logIn(page, hala.email);
  await page.goto(`/profile/${yara.id}`);
  await page.getByRole("button", { name: `Message ${yara.name}`, exact: true }).click();
  await expect(page).toHaveURL(/\/messages\/[0-9a-f-]{36}$/, { timeout: 30_000 });
  conversationPath = new URL(page.url()).pathname;
  // Visible label, and the count stays out of the way until the limit is near.
  await expect(page.getByText(`Message ${yara.name}`, { exact: true })).toBeVisible();
  await sendTo(page, yara.name, "Are you free to review the lab report?");
  await sendTo(page, yara.name, "Library, third floor, after 4?");
  await box(page, yara.name).fill("x".repeat(1850));
  await expect(page.getByText("1850/2000")).toBeVisible();
  await box(page, yara.name).fill("");
  await attach(testInfo, page, "conversation-sender-desktop-1280");

  await logIn(page, yara.email);
  await page.goto("/messages");
  // One count, said the same way above the inbox, in the title and in the header.
  await expect(page.getByRole("main").getByText("1 unread conversation", { exact: true })).toBeVisible();
  await expect(page).toHaveTitle("(1) Messages · CampusConnect");
  // The Menu button carries a dot, described for screen readers, so the count isn't only inside the menu.
  const menu = page.getByRole("button", { name: "Menu", exact: true });
  await expect(menu).toHaveAccessibleDescription("1 unread conversation");
  await menu.click();
  await expect(page.getByRole("banner").getByRole("link", { name: "Messages (1 unread conversation)" })).toBeVisible();
  await page.keyboard.press("Escape");
  const row = page.getByRole("list", { name: "Conversations" }).getByRole("link", { name: new RegExp(hala.name) });
  // How many of Hala's messages are unread, on the row and for screen readers.
  await expect(row).toContainText("2 unread messages: Library, third floor, after 4?");
  await expect(row.locator("time")).toHaveText(/^\d\d:\d\d$/);
  await atEveryWidth(page, testInfo, "inbox-unread");

  await page.setViewportSize(VIEWPORTS[0]);
  await bell(page).click();
  const panel = page.getByRole("dialog", { name: "Notifications" });
  await expect(panel.getByRole("heading", { name: "Today" })).toBeVisible({ timeout: 20_000 });
  await expect(panel.getByRole("link", { name: new RegExp(`^Unread: ${hala.name} sent you a message`) })).toHaveAttribute("href", conversationPath);
  await attach(testInfo, page, "bell-open-desktop-1280");
  await page.keyboard.press("Escape");

  await page.goto("/notifications");
  await expect(page.getByRole("heading", { name: "1 unread" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 3, name: "Today" })).toBeVisible();
  await atEveryWidth(page, testInfo, "notifications");

  await page.goto(conversationPath);
  const log = page.getByRole("log", { name: `Messages with ${hala.name}` });
  await expect(log.getByText("Today", { exact: true })).toBeVisible();
  await expect(log.getByRole("listitem").filter({ hasText: "Library, third floor" }).locator("time")).toHaveText(/^\d\d:\d\d$/);
  // Opens at the newest message.
  expect(await log.evaluate((element) => element.scrollHeight - element.scrollTop - element.clientHeight)).toBeLessThan(2);
  await atEveryWidth(page, testInfo, "conversation");
  await page.setViewportSize(VIEWPORTS[2]);
  await expect(page.getByRole("link", { name: "Back to inbox" })).toBeVisible();
  await page.setViewportSize(VIEWPORTS[0]);

  // Opening it marked it read everywhere.
  await page.goto("/messages");
  await expect(page).toHaveTitle("Messages · CampusConnect");
  await expect(bell(page)).toHaveAccessibleName("Notifications");
  await expect(page.getByRole("button", { name: "Menu", exact: true })).toHaveAccessibleDescription("");
});

test("keyboard only: open the bell, follow a notification, reply with Ctrl+Enter, go back to the inbox", async ({ page }, testInfo) => {
  await logIn(page, hala.email);
  await page.goto(conversationPath);
  await sendTo(page, yara.name, "Bring your laptop too");

  await logIn(page, yara.email);
  await page.setViewportSize(VIEWPORTS[0]);
  await page.goto("/messages");
  await expect(bell(page)).toHaveAccessibleName("Notifications, 1 unread");

  // Tab from the top of the page to the bell, and open it with Enter.
  await page.locator("body").focus();
  for (let i = 0; i < 12 && !(await bell(page).evaluate((element) => element === document.activeElement)); i++) {
    await page.keyboard.press("Tab");
  }
  await expect(bell(page)).toBeFocused();
  await page.keyboard.press("Enter");
  const panel = page.getByRole("dialog", { name: "Notifications" });
  const item = panel.getByRole("link", { name: new RegExp(`^Unread: ${hala.name} sent you a message`) });
  await expect(item).toBeVisible({ timeout: 20_000 });

  // Escape closes it and gives focus back to the bell; Enter opens it again.
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(bell(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(item).toBeVisible({ timeout: 20_000 });

  // Into the panel and onto the notification, then Enter follows it.
  for (let i = 0; i < 6 && !(await item.evaluate((element) => element === document.activeElement)); i++) {
    await page.keyboard.press("Tab");
  }
  await expect(item).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`${conversationPath}$`), { timeout: 20_000 });

  // To the message box, and reply with Ctrl+Enter.
  const reply = box(page, hala.name);
  await expect(page.getByRole("log").getByText("Bring your laptop too")).toBeVisible();
  for (let i = 0; i < 12 && !(await reply.evaluate((element) => element === document.activeElement)); i++) {
    await page.keyboard.press("Tab");
  }
  await expect(reply).toBeFocused();
  await page.keyboard.type("Yes, see you at 4");
  await page.keyboard.press("Control+Enter");
  await expect(page.getByRole("log").getByText("Yes, see you at 4")).toBeVisible();
  await expect(reply).toHaveValue("");
  await expect(reply).toBeFocused();
  await expect(page.getByRole("log").getByText("Sending…")).toHaveCount(0);
  await attach(testInfo, page, "keyboard-reply-desktop-1280");

  // On a wide screen the conversation list sits beside the thread (the back arrow is for phones):
  // Shift+Tab reaches the open conversation's row, which already shows the reply.
  const row = page.getByRole("list", { name: "Conversations" }).getByRole("link", { name: new RegExp(hala.name) });
  for (let i = 0; i < 12 && !(await row.evaluate((element) => element === document.activeElement)); i++) {
    await page.keyboard.press("Shift+Tab");
  }
  await expect(row).toBeFocused();
  await expect(row).toHaveAttribute("aria-current", "page");
  await expect(row).toContainText("Yes, see you at 4");
  await expect(bell(page)).toHaveAccessibleName("Notifications");
});

test("a failed send keeps the text and says Couldn't send, and Try again sends it", async ({ page, request }, testInfo) => {
  await logIn(page, hala.email);
  await page.goto(conversationPath);

  await request.post(`${MOCK}/test/messaging/fail-next?user=${hala.id}&what=send`);
  await box(page, yara.name).fill("Draft that must not be lost");
  await box(page, yara.name).press("Control+Enter");
  const alert = page.getByRole("alert").filter({ hasText: "Couldn't send." });
  await expect(alert).toBeVisible({ timeout: 20_000 });
  await expect(box(page, yara.name)).toHaveValue("Draft that must not be lost");
  await expect(page.getByRole("log").getByText("Draft that must not be lost")).toHaveCount(0);
  for (const viewport of [VIEWPORTS[0], VIEWPORTS[2]]) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await attach(testInfo, page, `send-failed-${viewport.name}`);
  }
  await page.setViewportSize(VIEWPORTS[0]);

  await alert.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("log").getByText("Draft that must not be lost")).toBeVisible();
  // Saved, not only shown: the next test needs it as Yara's unread message,
  // and closing the page mid-send would drop it.
  await expect(page.getByRole("log").getByText("Sending…")).toHaveCount(0);
  await expect(alert).toHaveCount(0);
  await expect(box(page, yara.name)).toHaveValue("");
});

test("failed mark-reads say so, and Try again works", async ({ page, request }, testInfo) => {
  await logIn(page, yara.email);

  // Opening the conversation fails to mark it read (Hala's draft above is
  // unread); the message offers Try again. The reads keep failing until
  // cleared, because the view also retries by itself (tab shown again).
  await request.post(`${MOCK}/test/messaging/fail-next?user=${yara.id}&what=read&until=cleared`);
  await page.goto(conversationPath);
  const readAlert = page.getByRole("alert").filter({ hasText: "Couldn't mark this conversation as read." });
  await expect(readAlert).toBeVisible({ timeout: 20_000 });
  await request.post(`${MOCK}/test/messaging/fail-clear?user=${yara.id}`);
  await readAlert.getByRole("button", { name: "Try again" }).click();
  await expect(readAlert).toHaveCount(0);

  // A new message, then a failed Mark all as read on /notifications.
  await logIn(page, hala.email);
  await page.goto(conversationPath);
  await sendTo(page, yara.name, "One last thing");
  await logIn(page, yara.email);
  await page.goto("/notifications");
  await request.post(`${MOCK}/test/notifications/fail-next?user=${yara.id}`);
  await page.getByRole("button", { name: "Mark all as read" }).click();
  const markAlert = page.getByRole("alert").filter({ hasText: "Couldn't mark your notifications as read." });
  await expect(markAlert).toBeVisible();
  await expect(page.getByRole("heading", { name: "1 unread" })).toBeVisible();
  await attach(testInfo, page, "mark-all-failed-desktop-1280");

  await markAlert.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Marked 1 notification as read.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "All read" })).toBeVisible();
  await expect(bell(page)).toHaveAccessibleName("Notifications");
  await attach(testInfo, page, "mark-all-confirmed-desktop-1280");
});

test("a club's announcement reaches its members, and the bell and /notifications open the same announcement", async ({ page, request }, testInfo) => {
  // What the club announcement trigger does for a member (tests/db/club-notifications.test.mjs checks the trigger).
  const announcement = "/clubs/robotics-club/announcements/30000000-0000-4000-8000-000000000001";
  await request.post(`${MOCK}/test/notifications/club-announcement?user=${ziad.id}&announcement=30000000-0000-4000-8000-000000000001`);
  await logIn(page, ziad.email);
  await page.setViewportSize(VIEWPORTS[0]);
  await expect(bell(page)).toHaveAccessibleName("Notifications, 1 unread");

  await bell(page).click();
  const sentence = /^Unread: Robotics Club posted an announcement: "Robotics workshop"/;
  const inPanel = page.getByRole("dialog", { name: "Notifications" }).getByRole("link", { name: sentence });
  await expect(inPanel).toHaveAttribute("href", announcement, { timeout: 20_000 });
  await attach(testInfo, page, "bell-club-announcement-desktop-1280");
  await page.keyboard.press("Escape");

  await page.goto("/notifications");
  const onPage = page.getByRole("main").getByRole("link", { name: sentence });
  await expect(onPage).toHaveAttribute("href", announcement);
  await onPage.click();
  await expect(page).toHaveURL(new RegExp(`${announcement}$`), { timeout: 20_000 });
  await expect(page.getByRole("heading", { name: "Robotics workshop" })).toBeVisible();
  // Opening it marked it read (club pages have their own header, without the bell).
  await page.goto("/notifications");
  await expect(page.getByRole("heading", { name: "All read" })).toBeVisible();
});
