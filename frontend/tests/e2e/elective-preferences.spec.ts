import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, email = "electives-owner@mail.aub.edu") {
  await page.goto("/login");
  await page.getByLabel("University email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("test-verified-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/home$/, { timeout: 15_000 });
}

const step = (page: Page, name: string) => page.getByRole("navigation", { name: "Steps" }).getByRole("button", { name });
const saveAndFinish = (page: Page) => page.getByRole("button", { name: "Save and finish" });

test("a questionnaire keeps values across steps, goes to the step with the error, saves and reloads", async ({ page }) => {
  await login(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("link", { name: "Elective preferences", exact: true }).click();

  // Text that was typed but not added is added when moving on.
  await page.getByLabel("Interests", { exact: true }).fill("robotics");
  await page.getByRole("button", { name: "Continue" }).click();
  await step(page, "Interests").click();
  await expect(page.getByRole("button", { name: "Remove robotics" })).toBeVisible();

  // Enter and comma add a tag too.
  await page.getByLabel("Interests", { exact: true }).fill("فن");
  await page.getByLabel("Interests", { exact: true }).press("Enter");
  await page.getByLabel("Interests", { exact: true }).pressSequentially("design,");
  await expect(page.getByRole("button", { name: "Remove design" })).toBeVisible();

  await step(page, "History").click();
  await page.getByLabel("Completed course codes", { exact: true }).fill("FAKE 999");
  await page.getByRole("button", { name: "Save preferences" }).click();
  // The error is shown on the History step, and nothing typed is lost.
  await expect(page.locator("main").getByRole("alert")).toContainText("catalogue");
  await expect(page.getByLabel("Completed course codes", { exact: true })).toBeVisible();
  await step(page, "Interests").click();
  await expect(page.getByRole("button", { name: "Remove robotics" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove فن" })).toBeVisible();

  await step(page, "History").click();
  await page.getByRole("button", { name: "Remove FAKE 999" }).click();
  await page.getByLabel("Completed course codes", { exact: true }).fill("cmps 101");
  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect(page.getByRole("status")).toContainText("Preferences saved");
  await page.reload();
  await expect(page.getByRole("button", { name: "Remove robotics" })).toBeVisible();
  await step(page, "History").click();
  await expect(page.getByRole("button", { name: "Remove CMPS 101" })).toBeVisible();
});

test("a limit error keeps what was typed", async ({ page }) => {
  await login(page, "electives-validation@mail.aub.edu");
  await page.goto("/electives/preferences");
  const interests = page.getByLabel("Interests", { exact: true });
  await interests.fill(Array.from({ length: 11 }, (_, i) => `interest${i}`).join(", "));
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("alert").first()).toContainText("10");
  // Still on the first step, with the extra entry left in the box.
  await expect(interests).toHaveValue("interest10");
  await expect(page.getByText("10 of 10")).toBeVisible();
});

test("save failures keep the input and hide database details", async ({ page }) => {
  await login(page, "electives-failure@mail.aub.edu");
  await page.goto("/electives/preferences");
  await page.getByLabel("Interests", { exact: true }).fill("robotics");
  await saveAndFinish(page).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("please try again");
  await expect(page.getByRole("button", { name: "Remove robotics" })).toBeVisible();
  await expect(page.locator("main")).not.toContainText("private SQL details");
});

test("schedule filters are never dropped silently without a semester", async ({ page }) => {
  await login(page, "recommendations-offerings@mail.aub.edu");
  await page.goto("/electives/preferences");
  await page.getByLabel("Interests", { exact: true }).fill("operating");
  await step(page, "Schedule").click();
  await page.getByRole("button", { name: "Spring 2027", exact: false }).first().click();
  await page.getByRole("button", { name: "MWF", exact: true }).click();
  await page.getByRole("button", { name: "All catalogue courses" }).click();
  // The filters are kept, and saving without a semester asks what to do instead of deleting them.
  await expect(page.getByText("Your schedule filters are kept.")).toBeVisible();
  await saveAndFinish(page).click();
  await expect(page.getByRole("alert")).toContainText("Choose a semester");
  await page.getByRole("button", { name: "Clear schedule filters" }).click();
  await saveAndFinish(page).click();
  await expect(page.getByRole("status")).toContainText("Preferences saved");
});

test("signed-out visitors are sent to login", async ({ page }) => {
  await page.goto("/electives/preferences");
  await expect(page).toHaveURL(/\/login/);
});
