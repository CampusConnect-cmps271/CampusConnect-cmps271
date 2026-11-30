import { expect, test, type Page, type TestInfo } from "@playwright/test";

// SCRUM-303 evidence, with its follow-up (the calendar and the planner as two
// windows): the planner's typical week at desktop, tablet and 360px, its
// legend and section preview, a course clash fixed from the conflict list,
// the calendar's Today view, a keyboard-only run and the time-zone note.
// Screenshots are attached to the Playwright report. Runs against the mocked Supabase (mock-planner.mjs);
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

/** On a plan's page: copies the plan into the calendar (SCRUM-303 follow-up). */
async function commit(page: Page) {
  const panel = page.getByRole("region", { name: "Your calendar" });
  await panel.getByRole("button", { name: "Add to calendar" }).click();
  await expect(panel.getByText(/ is in your calendar\.$/)).toBeVisible({ timeout: 20_000 });
}

test("the planner's typical week at desktop, tablet and 360px, its legend, and a section preview", async ({ page }, testInfo) => {
  await logIn(page, "planner-polish@mail.aub.edu");
  const plan = await planWithMath202(page);
  const week = page.getByRole("region", { name: "Your week" });

  await test.step("one typical week: every class on its weekday, named by day, with nothing to add", async () => {
    // Section 2 meets Tue and Thu 11:00-12:15; its recitation Wed 16:00-16:50.
    await expect(week.getByRole("link", { name: "MATH 202 11:00–12:15, Tuesday, class" })).toBeVisible();
    await expect(week.getByRole("link", { name: "MATH 202 11:00–12:15, Thursday, class" })).toBeVisible();
    await expect(week.getByRole("link", { name: /, \w{3}, \d+ \w{3} 20\d\d,/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Add an item/ })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Today", exact: true })).toHaveCount(0);
    await expect(page.getByText("Planning only: your calendar changes when you add this plan.")).toBeVisible();
  });

  await test.step("the legend explains every kind on it in words and icons", async () => {
    const key = page.getByRole("list", { name: "Key" });
    for (const text of ["Class: from AUB's schedule (Resis)", "Tentative, entered by you", "Overlap"]) {
      await expect(key.getByText(text, { exact: true })).toBeVisible();
    }
    await expect(key.getByText("Your item", { exact: true })).toHaveCount(0);
    await expect(key.locator("svg")).toHaveCount(3);
    await testInfo.attach("legend", { body: await key.screenshot(), contentType: "image/png" });
  });

  await test.step("the week fits at every width", async () => {
    await expect(page.getByText("Times are Beirut time.")).toBeVisible();
    for (const viewport of VIEWPORTS) {
      await page.setViewportSize(viewport);
      await expectFits(page);
      await attach(testInfo, page, `planner-week-${viewport.name}`);
    }
    // The phone list names each day.
    await expect(page.getByRole("list", { name: "Classes by weekday" }).getByRole("heading", { name: "Tuesday" })).toBeVisible();
    await page.setViewportSize(VIEWPORTS[0]);
  });

  const card = page.getByRole("article", { name: /^MATH 202 / });
  const planCourseId = ((await card.getAttribute("id")) ?? "").replace(/^course-/, "");
  const picker = page.getByRole("region", { name: "Choose a section of MATH 202" });
  const previews = week.getByRole("link", { name: /, class, preview, not saved/ });

  await test.step("selecting a section previews it on the week at once, in place of the saved one", async () => {
    await page.goto(`${plan}?sections=${planCourseId}#course-${planCourseId}`);
    // The saved choice (Section 2 and its recitation) is previewed as soon as the picker opens.
    await expect(previews.filter({ hasText: "11:00" }).first()).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("list", { name: "Key" }).getByText("Preview", { exact: true })).toBeVisible();

    await picker.getByLabel(/^Section 1 · CRN 90011/).check();
    await expect(week.getByRole("link", { name: "MATH 202 09:00–09:50, Monday, class, preview, not saved" })).toBeVisible();
    await expect(week.getByRole("link", { name: "MATH 202 09:00–09:50, Friday, class, preview, not saved" })).toBeVisible();
    // Section 2 would be replaced: its Tuesday class is off the week while previewing.
    await expect(week.getByRole("link", { name: /^MATH 202 11:00–12:15, Tuesday/ })).toHaveCount(0);
    await attach(testInfo, page, "section-preview-desktop-1280");

    await page.setViewportSize(VIEWPORTS[2]);
    await expect(page.getByRole("list", { name: "Classes by weekday" }).getByRole("link", { name: /^09:00–09:50 MATH 202 Preview, Monday/ })).toBeVisible();
    await expectFits(page);
    await attach(testInfo, page, "section-preview-phone-360");
    await page.setViewportSize(VIEWPORTS[0]);
  });

  await test.step("Cancel takes the preview off and puts the saved section back", async () => {
    await picker.getByRole("link", { name: "Cancel" }).click();
    await expect(picker).toHaveCount(0);
    await expect(previews).toHaveCount(0);
    await expect(page.getByRole("list", { name: "Key" }).getByText("Preview", { exact: true })).toHaveCount(0);
    await expect(week.getByRole("link", { name: "MATH 202 11:00–12:15, Tuesday, class" })).toBeVisible();
  });
});

test("a course clash in the planner is fixed from the conflict list, which says so and takes focus", { tag: ["@critical", "@desktop"] }, async ({ page, request }, testInfo) => {
  // SCRUM-308: start its accounts afresh, so the test can run again.
  await request.post("http://127.0.0.1:3101/test/reset?emails=planner-fix@mail.aub.edu");
  // The mock's plan for this student has typed (tentative) times: CMPS 240 all day, MATH 201 at 09:00 and 15:00.
  await logIn(page, "planner-fix@mail.aub.edu");
  await page.goto("/planner");
  await page.getByRole("link", { name: /Fall 2026/ }).click();
  await expect(page).toHaveURL(/\/planner\/[0-9a-f-]{36}$/, { timeout: 20_000 });

  await expect(page.getByRole("heading", { level: 2, name: /conflicts? found/ })).toBeVisible();
  await expect(page.getByRole("region", { name: "Your week" }).getByRole("link", { name: /^MATH 201 09:00–10:15, Monday, class, tentative, entered by you, overlaps something else$/ })).toBeVisible();
  await attach(testInfo, page, "planner-conflict-desktop-1280");

  const fixes = page.getByRole("list", { name: /^Fixes for CMPS 240 and MATH 201/ }).first();
  await fixes.locator("summary", { hasText: "Remove from plan (MATH 201)" }).click();
  await fixes.getByRole("button", { name: "Remove MATH 201", exact: true }).click();
  const resolved = page.getByText(/^Overlap resolved: CMPS 240 and MATH 201 no longer overlap\./);
  await expect(resolved).toBeVisible({ timeout: 20_000 });
  await expect(resolved).toBeFocused();
  await expect(page.getByRole("heading", { level: 2, name: "No conflicts" })).toBeVisible();
  await attach(testInfo, page, "planner-conflict-resolved-desktop-1280");
});

test("Today on the calendar lists the Beirut day in time order, with Now, Next and the day's overlap marks", async ({ page }, testInfo) => {
  await logIn(page, "planner-today@mail.aub.edu");
  await page.goto("/planner");
  await page.getByRole("link", { name: /Fall 2026/ }).click();
  await expect(page).toHaveURL(/\/planner\/[0-9a-f-]{36}$/, { timeout: 20_000 });
  await commit(page);
  await page.goto("/calendar");
  await page.getByRole("link", { name: "Today", exact: true }).click();
  await expect(page).toHaveURL(/\/calendar\?view=today$/, { timeout: 20_000 });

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
      await attach(testInfo, page, `calendar-week-${viewport.name}`);
    }
  });
});

test.describe("on a device set to another time zone", () => {
  test.use({ timezoneId: "Europe/Paris" });

  test("the calendar and the planner say times are Beirut time, and name the device's zone", async ({ page, browser }, testInfo) => {
    await logIn(page, "planner-tz@mail.aub.edu");
    await page.goto("/calendar");
    await expect(page.getByText("Times are Beirut time.")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/Your device is set to UTC\+[12] \(Europe\/Paris\); times here are Beirut time\./)).toBeVisible();
    await attach(testInfo, page, "time-zone-note-paris");
    await page.goto("/planner");
    await page.getByRole("link", { name: /Fall 2026/ }).click();
    await expect(page.getByText(/Your device is set to UTC\+[12] \(Europe\/Paris\)/)).toBeVisible({ timeout: 20_000 });

    // The same calendar in a browser on Beirut time: no device note.
    const beirut = await browser.newContext({ timezoneId: "Asia/Beirut" });
    const local = await beirut.newPage();
    await logIn(local, "planner-tz@mail.aub.edu");
    await local.goto("/calendar");
    await expect(local.getByText("Times are Beirut time.")).toBeVisible();
    await expect(local.getByText(/Your device is set to/)).toHaveCount(0);
    await beirut.close();
  });
});

test("keyboard only: add a course, choose its section, add the plan to the calendar and fix an overlap there", async ({ page }, testInfo) => {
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

  await test.step("add the plan to the calendar", async () => {
    await page.getByRole("button", { name: "Add to calendar" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("link", { name: "Open calendar" })).toBeVisible({ timeout: 20_000 });
  });

  await test.step("an item during the class is an overlap, and moving it clears it", async () => {
    await page.goto("/calendar?week=2027-02-15");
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
    const item = page.getByRole("button", { name: /^Edit Tutoring / }).first();
    await expect(item).toHaveAccessibleName(/overlaps something else$/);

    await openDialog(page, async () => {
      await item.focus();
      await page.keyboard.press("Enter");
    });
    await dialog(page).getByLabel("Starts").fill("13:00");
    await dialog(page).getByLabel("Ends").fill("14:00");
    await dialog(page).getByRole("button", { name: "Save changes" }).focus();
    await page.keyboard.press("Enter");
    await expect(dialog(page)).toBeHidden({ timeout: 15_000 });
    await expect(page.getByRole("button", { name: /^Edit Tutoring / }).first()).toHaveAccessibleName(/, your item$/);
    await attach(testInfo, page, "keyboard-calendar-overlap-fixed");
  });
});
