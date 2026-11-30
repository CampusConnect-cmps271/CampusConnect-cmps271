import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

// SCRUM-308: the events journey, which had no browser test. Event discovery
// and paging, saving an event with a reminder, changing the reminder, the
// "going" mark putting it on the calendar, unsaving, and an event cancelled
// after it was saved. Against the mocked Supabase (mock-events.mjs) with
// synthetic events whose dates follow the clock, so they stay upcoming. The
// reminder's delivery is the database's job: tests/db/event-reminders and
// event-reminder-delivery cover it.
const lina = { email: "events-lina@mail.aub.edu" };
const omar = { email: "events-omar@mail.aub.edu" };
const MOCK = "http://127.0.0.1:3101";

// In order on one worker (they share the mock's events), but each stands alone after the reset.
test.describe.configure({ mode: "default", timeout: 120_000 });

type Fixture = { id: string; title: string; starts_at: string };

async function logIn(page: Page, email: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("University email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("test-verified-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/(home|profile)$/, { timeout: 30_000 });
}

async function fixture(request: APIRequestContext, title: string): Promise<Fixture> {
  const events = (await (await request.get(`${MOCK}/test/events/fixtures`)).json()) as Fixture[];
  const found = events.find((event) => event.title === title);
  if (!found) throw new Error(`No fixture event ${title}`);
  return found;
}

/** The Monday of the Beirut week holding an instant, as the calendar's ?week= takes it. */
function beirutMonday(instant: string): string {
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Beirut" }).format(new Date(instant));
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}

const details = (page: Page) => page.getByRole("link", { name: /^View details for / });
const status = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });

test.beforeAll(async ({ request }) => {
  await request.post(`${MOCK}/test/events/reset`);
});

test("a student pages through events, saves one with a reminder, changes it, and it joins the calendar once they're going", { tag: ["@critical", "@desktop"] }, async ({ page, request }) => {
  const robotics = await fixture(request, "Robotics demo night");
  await logIn(page, lina.email);

  await test.step("the list pages forward to its last page, and past it is empty", async () => {
    await page.goto("/events");
    await expect(page.getByRole("heading", { level: 1, name: "Campus Events" })).toBeVisible();
    await expect(details(page)).toHaveCount(20);
    const pages = page.getByRole("navigation", { name: "Event pages" });
    await pages.getByRole("link", { name: "Next" }).click();
    await expect(page).toHaveURL(/[?&]page=2/);
    await expect(details(page)).toHaveCount(5);
    await expect(pages.getByRole("link", { name: "Next" })).toHaveCount(0);
    await expect(pages.getByRole("link", { name: "Previous" })).toBeVisible();

    await page.goto("/events?page=9");
    await expect(page.getByRole("heading", { name: "No events found" })).toBeVisible();
    await expect(details(page)).toHaveCount(0);
  });

  await test.step("saving with a reminder is confirmed and survives a reload", async () => {
    await page.goto("/events");
    await page.getByRole("link", { name: `View details for ${robotics.title}` }).click();
    await expect(page.getByRole("heading", { level: 1, name: robotics.title })).toBeVisible({ timeout: 20_000 });

    await page.getByLabel("Enable event reminder").check();
    await page.getByLabel("Remind Me").selectOption({ label: "1 hour before" });
    await page.getByRole("button", { name: "Save Event" }).click();
    await expect(status(page, "Event saved successfully.")).toBeVisible({ timeout: 20_000 });

    await page.reload();
    await expect(page.getByRole("button", { name: "Update Reminder Preferences" })).toBeVisible();
    await expect(page.getByLabel("Enable event reminder")).toBeChecked();
    await expect(page.getByLabel("Remind Me")).toHaveValue("60");
  });

  await test.step("the reminder can be changed, and turned off without unsaving", async () => {
    await page.getByLabel("Remind Me").selectOption({ label: "1 day before" });
    await page.getByRole("button", { name: "Update Reminder Preferences" }).click();
    await expect(status(page, "Reminder preferences updated.")).toBeVisible({ timeout: 20_000 });
    await page.reload();
    await expect(page.getByLabel("Remind Me")).toHaveValue("1440");

    await page.getByLabel("Enable event reminder").uncheck();
    await page.getByRole("button", { name: "Update Reminder Preferences" }).click();
    await expect(status(page, "Reminder disabled. The event remains saved.")).toBeVisible({ timeout: 20_000 });
    await page.getByLabel("Enable event reminder").check();
    await page.getByRole("button", { name: "Update Reminder Preferences" }).click();
    await expect(status(page, "Reminder preferences updated.")).toBeVisible({ timeout: 20_000 });
  });

  await test.step("going puts it on the calendar; unsaving takes it off", async () => {
    await page.getByRole("button", { name: "I'm going" }).click();
    await expect(page.getByText("You're going: it's on your calendar.")).toBeVisible({ timeout: 20_000 });

    await page.goto(`/calendar?week=${beirutMonday(robotics.starts_at)}`);
    await expect(page.getByRole("link", { name: new RegExp(`^${robotics.title}[ ,].*, event`) }).first()).toBeVisible({ timeout: 20_000 });

    await page.goto(`/events/${robotics.id}`);
    await page.getByRole("button", { name: "Unsave Event" }).click();
    await expect(status(page, "Event removed from saved events.")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("button", { name: "I'm going" })).toHaveCount(0);
    await page.goto(`/calendar?week=${beirutMonday(robotics.starts_at)}`);
    await expect(page.getByRole("link", { name: new RegExp(`^${robotics.title}[ ,]`) })).toHaveCount(0);
  });
});

test("an event cancelled after a student saved it stays in their list and calendar, marked cancelled", async ({ page, request }) => {
  const concert = await fixture(request, "Concert in the Green Oval");
  await logIn(page, omar.email);
  await page.goto(`/events/${concert.id}`);
  await page.getByRole("button", { name: "Save Event" }).click();
  await expect(status(page, "Event saved successfully.")).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "I'm going" }).click();
  await expect(page.getByText("You're going: it's on your calendar.")).toBeVisible({ timeout: 20_000 });

  // The organizer cancels it.
  await request.post(`${MOCK}/test/events/cancel?id=${concert.id}`);

  // Its page still opens for the student who saved it, says it was cancelled,
  // and offers only to take it off the calendar or remove it.
  await page.goto(`/events/${concert.id}`);
  await expect(page.getByRole("heading", { name: "Event Cancelled" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("It's still on your calendar, marked cancelled.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Update Reminder Preferences" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Unsave Event" })).toBeVisible();

  // It leaves the public list, but stays in the student's saved list and calendar.
  await page.goto("/events");
  await expect(page.getByRole("link", { name: `View details for ${concert.title}` })).toHaveCount(0);
  await page.goto("/saved");
  const savedEvents = page.getByRole("region", { name: "Saved events" });
  await expect(savedEvents.getByRole("link", { name: concert.title })).toBeVisible({ timeout: 20_000 });
  await expect(savedEvents.getByText("Cancelled", { exact: true })).toBeVisible();
  await page.goto(`/calendar?week=${beirutMonday(concert.starts_at)}`);
  await expect(page.getByRole("heading", { level: 1, name: "Your calendar" })).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(`^${concert.title} \\(cancelled\\)`) }).first()).toBeVisible();
});

test("an unknown event is not found, and signed-out visitors are sent to log in", async ({ page }) => {
  await logIn(page, lina.email);
  await page.goto("/events/00000000-0000-4000-a000-000000000999");
  await expect(page.getByRole("heading", { name: "This page could not be found." })).toBeVisible({ timeout: 20_000 });

  await page.context().clearCookies();
  await page.goto("/events");
  await expect(page).toHaveURL(/\/login\?next=%2Fevents$/);
  await page.goto("/events/00000000-0000-4000-a000-000000000900");
  await expect(page).toHaveURL(/\/login\?next=/);
});

test("on a 360px phone the events list and an event's reminder settings fit", { tag: "@critical" }, async ({ page, request }) => {
  const robotics = await fixture(request, "Robotics demo night");
  await page.setViewportSize({ width: 360, height: 800 });
  await logIn(page, lina.email);
  const fits = async () =>
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

  await page.goto("/events");
  await expect(details(page).first()).toBeVisible();
  await fits();
  await page.goto(`/events/${robotics.id}`);
  await expect(page.getByLabel("Remind Me")).toBeVisible();
  await expect(page.getByRole("button", { name: /^(Save Event|Update Reminder Preferences)$/ })).toBeVisible();
  await fits();
});

// A loading screen above a page's notFound() would make Next answer 200 once
// streaming starts, so these checks sit above the loading screens (SCRUM-308).
test("unknown event, plan and club links answer a real 404", async ({ page }) => {
  const unknown = "00000000-0000-4000-a000-000000000999";
  const paths = [
    `/events/${unknown}`,
    `/events/${unknown}/edit`,
    `/planner/${unknown}`,
    "/clubs/no-such-club",
    `/clubs/no-such-club/announcements/${unknown}`,
  ];
  await logIn(page, lina.email);
  const statuses = [];
  for (const path of paths) statuses.push((await page.goto(path))?.status());
  expect(statuses).toEqual(paths.map(() => 404));
});
