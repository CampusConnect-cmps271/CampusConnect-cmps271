import { expect, test, type Page, type TestInfo } from "@playwright/test";

// SCRUM-303 evidence: the polished planner at desktop, tablet and 360px, the
// Today view, the legend, a conflict fixed from the conflict list, a
// keyboard-only run and the time-zone note. Screenshots are attached to the
// Playwright report. Runs against the mocked Supabase (mock-planner.mjs);
// every test signs in as its own student. Section times are the mock's
// synthetic ones, not AUB's.

test.describe.configure({ timeout: 120_000 });

const VIEWPORTS = [
  { name: "desktop-1280", width: 1280, height: 900 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "phone-360", width: 360, height: 800 },
] as const;

async function logIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("University email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("test-verified-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/(home|profile)$/, { timeout: 30_000 });
}

/** A full-page screenshot with the planner's fades finished, so nothing is caught half drawn. */
async function attach(testInfo: TestInfo, page: Page, name: string) {
  await testInfo.attach(name, { body: await page.screenshot({ fullPage: true, animations: "disabled" }), contentType: "image/png" });
}

/** No sideways scrolling, measured as sprint5-polish.spec.ts does. */
async function expectFits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}

const dialog = (page: Page) => page.getByRole("dialog");

/** Opens the item dialog, retrying until React has hydrated the calendar. */
async function openDialog(page: Page, open: () => Promise<void>) {
  await expect(async () => {
    if (!(await dialog(page).isVisible())) await open();
    await expect(dialog(page)).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
}

/** A Spring 2027 plan (linked to the mock's imported schedule) with MATH 202, Section 2: Tue/Thu 11:00–12:15. */
async function planWithMath202(page: Page) {
  await page.goto("/planner");
  await page.getByLabel("Term").selectOption("Spring 2027");
  await page.getByRole("button", { name: "Create plan" }).click();
  await expect(page).toHaveURL(/\/planner\/[0-9a-f-]{36}$/, { timeout: 30_000 });
  await page.getByLabel("Search the catalogue").fill("MATH 202");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByRole("button", { name: "Add MATH 202 to this plan" }).click();
  const picker = page.getByRole("region", { name: "Choose a section of MATH 202" });
  await expect(picker.getByText(/^Linked: CRN/).first()).toBeVisible({ timeout: 20_000 });
  await picker.getByLabel(/^Section 2 · CRN 90012 · Lecture/).check();
  await picker.getByRole("button", { name: "Use this section" }).click();
  await expect(page).toHaveURL(/done=/, { timeout: 20_000 });
  return new URL(page.url()).pathname;
}

test("the week view at desktop, tablet and 360px, its legend, and a conflict fixed from the conflict list", async ({ page }, testInfo) => {
  await logIn(page, "planner-polish@mail.aub.edu");
  const plan = await planWithMath202(page);
  await page.goto(`${plan}?week=2027-02-15`);

  await test.step("an item during a class is an overlap, with the fixes that apply to both", async () => {
    await openDialog(page, () => page.getByRole("button", { name: "Add an item on Tue, 16 Feb 2027" }).click());
    await dialog(page).getByLabel("Title").fill("Study group");
    await dialog(page).getByLabel("Starts").fill("11:30");
    await dialog(page).getByLabel("Ends").fill("12:30");
    await dialog(page).getByRole("button", { name: "Save item" }).click();
    await expect(dialog(page)).toBeHidden({ timeout: 15_000 });
    await expect(page.getByRole("status").filter({ hasText: "Added to your calendar." })).toBeVisible();
    await expect(page.getByRole("heading", { name: "1 conflict found" })).toBeVisible();
    const fixes = page.getByRole("list", { name: "Fixes for MATH 202 and Study group" });
    await expect(fixes.getByRole("link", { name: "Change section of MATH 202" })).toBeVisible();
    await expect(fixes.locator("summary", { hasText: "Remove from plan" })).toBeVisible();
    await expect(fixes.getByRole("button", { name: "Edit times of Study group" })).toBeVisible();
  });

  await test.step("the legend explains every kind in words and icons", async () => {
    const key = page.getByRole("list", { name: "Key" });
    for (const text of ["Class: from AUB's schedule (Resis)", "Tentative, entered by you", "Your item", "Event you're going to", "Overlap"]) {
      await expect(key.getByText(text, { exact: true })).toBeVisible();
    }
    await expect(key.locator("svg")).toHaveCount(5);
    await expect(page.getByText(/^No times yet: choose a section for the course\./)).toBeVisible();
    await testInfo.attach("legend", { body: await key.screenshot(), contentType: "image/png" });
  });

  await test.step("the week fits and is marked at every width", async () => {
    await expect(page.getByText("Times are Beirut time.")).toBeVisible();
    for (const viewport of VIEWPORTS) {
      await page.setViewportSize(viewport);
      await expectFits(page);
      await attach(testInfo, page, `week-conflict-${viewport.name}`);
    }
    // The phone list shows each entry's marks in words.
    await expect(page.getByRole("list", { name: "Your week" }).getByRole("link", { name: /^11:00–12:15 MATH 202 Overlap, / })).toBeVisible();
    await page.setViewportSize(VIEWPORTS[0]);
  });

  await test.step("Edit times fixes it in place, then says so and takes focus", async () => {
    await openDialog(page, () => page.getByRole("button", { name: "Edit times of Study group" }).click());
    await dialog(page).getByLabel("Starts").fill("13:00");
    await dialog(page).getByLabel("Ends").fill("14:00");
    await dialog(page).getByRole("button", { name: "Save changes" }).click();
    await expect(dialog(page)).toBeHidden({ timeout: 15_000 });
    const resolved = page.getByText("Overlap resolved: MATH 202 and Study group no longer overlap.");
    await expect(resolved).toBeVisible();
    await expect(resolved).toBeFocused();
    await expect(page.getByRole("heading", { name: "No conflicts" })).toBeVisible();
    await attach(testInfo, page, "conflict-resolved-desktop-1280");
  });

  const card = page.getByRole("article", { name: /^MATH 202 / });
  const planCourseId = ((await card.getAttribute("id")) ?? "").replace(/^course-/, "");
  const picker = page.getByRole("region", { name: "Choose a section of MATH 202" });
  const previews = page.locator("#calendar").getByRole("link", { name: /, class, preview, not saved/ });
  const heading = page.getByRole("heading", { level: 2, name: /20\d\d$/ });

  await test.step("selecting a section previews it on the calendar at once, in place of the saved one, with what it overlaps", async () => {
    await openDialog(page, () => page.getByRole("button", { name: "Add an item on Mon, 15 Feb 2027" }).click());
    await dialog(page).getByLabel("Title").fill("Office hours");
    await dialog(page).getByLabel("Starts").fill("09:30");
    await dialog(page).getByLabel("Ends").fill("10:30");
    await dialog(page).getByRole("button", { name: "Save item" }).click();
    await expect(dialog(page)).toBeHidden({ timeout: 15_000 });

    await page.goto(`${plan}?week=2027-02-15&sections=${planCourseId}#course-${planCourseId}`);
    // The saved choice (Section 2 and its recitation) is previewed as soon as the picker opens.
    await expect(previews.filter({ hasText: "11:00" }).first()).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("list", { name: "Key" }).getByText("Preview", { exact: true })).toBeVisible();

    const sectionOne = picker.getByLabel(/^Section 1 · CRN 90011/);
    await sectionOne.check();
    await expect(page.getByRole("link", { name: /^MATH 202 09:00–09:50, Mon, 15 Feb 2027, class, preview, not saved, overlaps something else$/ })).toBeVisible();
    // Section 2 would be replaced: its Tuesday class is off the calendar while previewing.
    await expect(page.locator("#calendar").getByRole("link", { name: /^MATH 202 11:00–12:15, Tue, 16 Feb 2027/ })).toHaveCount(0);
    await expect(sectionOne).toHaveAccessibleDescription("Overlaps Office hours · 15 Feb");
    // Beside the calendar the overlap shows there, not as a line in the picker.
    await expect(picker.getByText("Overlaps Office hours · 15 Feb", { exact: true })).toBeHidden();
    await attach(testInfo, page, "section-preview-desktop-1280");

    await page.setViewportSize(VIEWPORTS[2]);
    await expect(picker.getByText("Overlaps Office hours · 15 Feb", { exact: true })).toBeVisible();
    await expect(page.getByRole("list", { name: "Your week" }).getByRole("link", { name: /^09:00–09:50 MATH 202 Preview Overlap, / })).toBeVisible();
    await expectFits(page);
    await attach(testInfo, page, "section-preview-phone-360");
    await page.setViewportSize(VIEWPORTS[0]);
  });

  await test.step("Cancel takes the preview off and puts the saved section back", async () => {
    await picker.getByRole("link", { name: "Cancel" }).click();
    await expect(picker).toHaveCount(0);
    await expect(previews).toHaveCount(0);
    await expect(page.getByRole("list", { name: "Key" }).getByText("Preview", { exact: true })).toHaveCount(0);
    await expect(page.locator("#calendar").getByRole("link", { name: /^MATH 202 11:00–12:15, .+, class$/ }).first()).toBeVisible();
  });

  await test.step("a preview not on the shown view moves the calendar to the nearest week that has it, without reloading", async () => {
    await page.goto(`${plan}?view=today`);
    await expect(page.getByRole("heading", { level: 2, name: /^Today, / })).toBeVisible();
    await page.evaluate(() => Object.assign(window, { samePage: true }));
    // Today (29 Nov 2026 or later in the tests' runs) has no classes; the first week of classes does.
    await expect(async () => {
      if (!(await picker.isVisible())) await card.getByRole("link", { name: "Change section of MATH 202" }).click();
      await expect(picker).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 20_000 });
    await expect(heading).toHaveText("11–17 Jan 2027");
    await expect(page).toHaveURL(/[?&]week=2027-01-11/);
    await expect(previews.first()).toBeVisible();
    expect(await page.evaluate(() => (window as Window & { samePage?: boolean }).samePage)).toBe(true);
  });
});
test("Today lists the Beirut day in time order, with Now, Next and the week's conflict marks", async ({ page }, testInfo) => {
  await logIn(page, "planner-today@mail.aub.edu");
  // /planner's Today link goes through /calendar, which keeps ?view=today.
  await page.goto("/planner");
  await page.getByRole("link", { name: "Today", exact: true }).click();
  await expect(page).toHaveURL(/\/planner\/[0-9a-f-]{36}\?view=today#calendar$/, { timeout: 20_000 });

  const beirut = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Beirut", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date())
      .map((part) => [part.type, part.value]),
  );
  const minute = Number(beirut.hour) * 60 + Number(beirut.minute);

  await expect(page.getByRole("heading", { level: 2, name: /^Today, / })).toBeVisible();
  await expect(page.getByRole("link", { name: "Today", exact: true }).and(page.locator("[aria-current=page]"))).toBeVisible();

  await test.step("an all-day item added for today comes first", async () => {
    await openDialog(page, () => page.getByRole("button", { name: "Add an item today" }).click());
    await dialog(page).getByLabel("Title").fill("Lab report due");
    await dialog(page).getByRole("button", { name: "Save item" }).click();
    await expect(dialog(page)).toBeHidden({ timeout: 15_000 });
  });

  await test.step("entries are in time order, tentative and overlapping as in the week", async () => {
    const today = page.getByRole("list", { name: "Today" });
    await expect(today.getByRole("button", { name: /^Edit All day Lab report due, / })).toBeVisible();
    const names = await today.locator(":scope > li").evaluateAll((items) => items.map((item) => item.querySelector("a, button")?.getAttribute("aria-label") ?? ""));
    expect(names.map((name) => name.split(",")[0])).toEqual([
      "Edit All day Lab report due",
      "00:00–23:59 CMPS 240 Tentative Overlap",
      "09:00–10:15 MATH 201 Tentative Overlap",
      "15:00–16:15 MATH 201 Tentative Overlap",
    ]);
    expect(names.slice(1).every((name) => name.endsWith("class, tentative, entered by you, overlaps something else"))).toBe(true);
  });

  await test.step("Now names what is on, and Next what comes next while something is ahead", async () => {
    await expect(page.getByText(/CMPS 240 until 23:59/)).toBeVisible();
    if (minute < 9 * 60) await expect(page.getByText("Next: MATH 201 at 09:00")).toBeVisible();
    else if (minute < 15 * 60) await expect(page.getByText("Next: MATH 201 at 15:00")).toBeVisible();
    else await expect(page.getByText(/^Next:/)).toHaveCount(0);
  });

  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport);
    await expectFits(page);
    await attach(testInfo, page, `today-${viewport.name}`);
  }

  await test.step("Week goes back to the week view, with today marked", async () => {
    await page.setViewportSize(VIEWPORTS[0]);
    await page.getByRole("link", { name: "Week", exact: true }).click();
    await expect(page.getByRole("link", { name: "Week", exact: true })).toHaveAttribute("aria-current", "page");
    await expect(page.locator("[aria-current=date]").filter({ hasText: "Today" }).first()).toBeVisible();
    for (const viewport of VIEWPORTS) {
      await page.setViewportSize(viewport);
      await expectFits(page);
      await attach(testInfo, page, `week-today-marked-${viewport.name}`);
    }
  });
});

test.describe("on a device set to another time zone", () => {
  test.use({ timezoneId: "Europe/Paris" });

  test("the plan says times are Beirut time, and names the device's zone", async ({ page, browser }, testInfo) => {
    await logIn(page, "planner-tz@mail.aub.edu");
    await page.goto("/calendar");
    await expect(page).toHaveURL(/\/planner\/[0-9a-f-]{36}#calendar$/, { timeout: 20_000 });
    await expect(page.getByText("Times are Beirut time.")).toBeVisible();
    await expect(page.getByText(/Your device is set to UTC\+[12] \(Europe\/Paris\); times here are Beirut time\./)).toBeVisible();
    await attach(testInfo, page, "time-zone-note-paris");

    // The same plan in a browser on Beirut time: no device note.
    const beirut = await browser.newContext({ timezoneId: "Asia/Beirut" });
    const local = await beirut.newPage();
    await logIn(local, "planner-tz@mail.aub.edu");
    await local.goto("/calendar");
    await expect(local.getByText("Times are Beirut time.")).toBeVisible();
    await expect(local.getByText(/Your device is set to/)).toHaveCount(0);
    await beirut.close();
  });
});

test("keyboard only: add a course, choose its section and resolve a conflict", async ({ page }, testInfo) => {
  await logIn(page, "planner-kbd@mail.aub.edu");
  await page.goto("/planner");
  const term = page.getByLabel("Term");
  await expect(term).toBeVisible();
  await term.focus();
  await expect(term).toBeFocused();
  await term.selectOption("Spring 2027");
  await term.press("Tab");
  await expect(page.getByRole("link", { name: "official AUB academic calendar" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Create plan" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/planner\/[0-9a-f-]{36}$/, { timeout: 20_000 });
  const plan = new URL(page.url()).pathname;

  await test.step("add MATH 202 and choose its section", async () => {
    await page.getByLabel("Search the catalogue").focus();
    await page.keyboard.type("MATH 202");
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "Add MATH 202 to this plan" }).focus();
    await page.keyboard.press("Enter");
    const picker = page.getByRole("region", { name: "Choose a section of MATH 202" });
    await expect(picker.getByText(/^Linked: CRN/).first()).toBeVisible({ timeout: 20_000 });
    // Focus moved to the picker; the next Tab reaches its first section.
    await expect(picker.getByRole("heading", { name: "Choose a section of MATH 202" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(picker.getByRole("radio").first()).toBeFocused();
    await picker.getByLabel(/^Section 2 · CRN 90012 · Lecture/).focus();
    await page.keyboard.press("Space");
    await picker.getByRole("button", { name: "Use this section" }).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/done=/, { timeout: 20_000 });
    await expect(page.getByRole("article", { name: /^MATH 202 / }).getByText("Section saved.")).toBeVisible();
  });

  await test.step("an item during the class makes a conflict", async () => {
    await page.goto(`${plan}?week=2027-02-15`);
    await openDialog(page, async () => {
      await page.getByRole("button", { name: "Add an item on Tue, 16 Feb 2027" }).focus();
      await page.keyboard.press("Enter");
    });
    await expect(dialog(page).getByLabel("Title")).toBeFocused();
    await page.keyboard.type("Tutoring");
    await dialog(page).getByLabel("Starts").fill("11:00");
    await dialog(page).getByLabel("Ends").fill("12:00");
    await dialog(page).getByRole("button", { name: "Save item" }).focus();
    await page.keyboard.press("Enter");
    await expect(dialog(page)).toBeHidden({ timeout: 15_000 });
    await expect(page.getByRole("heading", { name: "1 conflict found" })).toBeVisible();
  });

  await test.step("resolve it from the conflict list, and focus comes back with a confirmation", async () => {
    await openDialog(page, async () => {
      await page.getByRole("button", { name: "Edit times of Tutoring" }).focus();
      await page.keyboard.press("Enter");
    });
    await dialog(page).getByLabel("Starts").fill("13:00");
    await dialog(page).getByLabel("Ends").fill("14:00");
    await dialog(page).getByRole("button", { name: "Save changes" }).focus();
    await page.keyboard.press("Enter");
    await expect(dialog(page)).toBeHidden({ timeout: 15_000 });
    const resolved = page.getByText("Overlap resolved: MATH 202 and Tutoring no longer overlap.");
    await expect(resolved).toBeFocused();
    await expect(page.getByRole("heading", { name: "No conflicts" })).toBeVisible();
    await attach(testInfo, page, "keyboard-conflict-resolved");
  });
});
