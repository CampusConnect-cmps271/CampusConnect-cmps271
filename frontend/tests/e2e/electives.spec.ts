import { expect, test, type Page } from "@playwright/test";
async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("University email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("test-verified-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/home$/, { timeout: 15_000 });
}
test("recommendations work without AI configuration and show prerequisite uncertainty", { tag: "@critical" }, async ({ page }) => {
  await login(page, "recommendations-ranking@mail.aub.edu"); await page.goto("/electives/preferences"); await openPersonalization(page);
  await page.getByLabel("Interests", { exact: true }).fill("computing");
  await page.getByLabel("Academic goals", { exact: true }).fill("Learn programming");
  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect(page.getByRole("status")).toHaveText("Preferences saved.");
  await page.getByRole("link", { name: "View elective recommendations →" }).click();
  await page.getByRole("button", { name: "Get recommendations" }).click();
  await expect(page.getByRole("status")).toHaveText("20 recommendations found.");
  await expect(page.getByText("Showing catalogue-based recommendations.", { exact: false })).toBeVisible();
  await expect(page.locator("article")).toHaveCount(20);
  await expect(page.getByText("Searched 33 courses across all departments.")).toBeVisible();
  const eece = page.locator("article").filter({ has: page.getByRole("link", { name: "EECE 463 · Computing and Robotics" }) });
  await expect(eece).toContainText("Department approval check");
  await expect(eece).toContainText("petition may be required");
  await expect(page.locator("article").first()).toContainText("Prerequisites: unknown");
  const first = page.locator("article").first();
  const [evidenceResponse] = await Promise.all([
    page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/api/electives/analysis" && response.request().method() === "POST",
      { timeout: 20_000 },
    ),
    first.getByRole("button", { name: "Explore review evidence" }).click(),
  ]);
  expect(evidenceResponse.ok()).toBe(true);
  await expect(first.getByText("3 reviews sampled from 3 published reviews.")).toBeVisible();
  await expect(first.getByText("AI analysis is not configured.", { exact: false })).toBeVisible();
  await first.getByText("Source review excerpts (up to 1,500 characters each)").click();
  await expect(first.getByText("Clear explanations and useful projects.")).toBeVisible();
  await expect(first.getByText("Removed evidence must not appear.")).toHaveCount(0);
  await expect(first.getByRole("link", { name: "Read source review" }).first()).toHaveAttribute("href", /#review-40000000-0000-4000-8000-000000000001$/);
  await page.setViewportSize({ width: 375, height: 812 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.route("**/api/electives/analysis", route => route.fulfill({ status: 503, json: { error: "unavailable" } }));
  await first.getByRole("button", { name: "Refresh review evidence" }).click();
  await expect(first.getByRole("alert")).toContainText("recommendations are still available");
  await expect(page.locator("article")).toHaveCount(20);
  await page.route("**/api/electives/recommendations", route => route.fulfill({ status: 503, json: { error: "Recommendations are temporarily unavailable." } }));
  await page.getByRole("button", { name: "Get recommendations" }).click();
  await expect(page.locator("main").getByRole("alert")).toHaveText("Recommendations are temporarily unavailable.");
});
test("empty catalogue has a useful empty state", async ({ page }) => {
  await login(page, "recommendations-empty@mail.aub.edu"); await page.goto("/electives/preferences"); await openPersonalization(page);
  await page.getByLabel("Interests", { exact: true }).fill("computing");
  await page.getByLabel("Academic goals", { exact: true }).fill("Learn programming");
  await page.getByRole("button", { name: "Save preferences" }).click(); await expect(page.getByRole("status")).toHaveText("Preferences saved.");
  await page.goto("/electives/recommendations"); await page.getByRole("button", { name: "Get recommendations" }).click();
  await expect(page.getByRole("status")).toHaveText("0 recommendations found.");
});
test("students without a major still get all-department results and a Profile prompt", async ({ page }) => {
  await login(page, "recommendations-no-major@mail.aub.edu");
  await page.goto("/electives/preferences"); await openPersonalization(page);
  await page.getByLabel("Interests", { exact: true }).fill("computing");
  await page.getByLabel("Academic goals", { exact: true }).fill("Learn programming");
  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect(page.getByRole("status")).toHaveText("Preferences saved.");
  await page.goto("/electives/recommendations");
  await page.getByRole("button", { name: "Get recommendations" }).click();
  await expect(page.getByRole("status")).toHaveText("20 recommendations found.");
  await expect(page.getByText("Add your major in Profile", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open Profile" })).toHaveAttribute("href", "/profile");
  await expect(page.getByRole("link", { name: "EECE 463 · Computing and Robotics" })).toBeVisible();
  await expect(page.getByText("petition may be required", { exact: false })).toHaveCount(0);
});
test("comma-separated interests stay grouped when saved and only complete groups are recommended", async ({ page }) => {
  await login(page, "recommendations-groups@mail.aub.edu");
  await page.goto("/electives/preferences"); await openPersonalization(page);
  await expect(page.locator("#interests-hint")).toContainText("software AND security, OR cryptography");
  await page.getByLabel("Interests", { exact: true }).fill("software security, cryptography");
  await page.getByLabel("Academic goals", { exact: true }).fill("software security");
  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect(page.getByRole("status")).toHaveText("Preferences saved.");
  await page.reload(); await openPersonalization(page);
  await expect(page.getByLabel("Interests", { exact: true })).toHaveValue("software security, cryptography");
  await page.getByRole("link", { name: "View elective recommendations →" }).click();
  await page.getByRole("button", { name: "Get recommendations" }).click();
  await expect(page.getByRole("status")).toHaveText("2 recommendations found.");
  await expect(page.locator("article")).toHaveCount(2);
  await expect(page.getByRole("link", { name: "CMPS 203 · Software Protection", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "EECE 463 · Cryptography", exact: true })).toBeVisible();
  await expect(page.locator("article").filter({ hasText: "CMPS 203" })).toContainText("Catalogue interest matches: software security.");
  await expect(page.getByRole("link", { name: /Software Design|Security Policy|Econometrics II/ })).toHaveCount(0);
  await page.getByRole("link", { name: "Edit your preferences" }).click(); await openPersonalization(page);
  await page.getByLabel("Interests", { exact: true }).fill("software security cryptography");
  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect(page.getByRole("status")).toHaveText("Preferences saved.");
  await page.getByRole("link", { name: "View elective recommendations →" }).click();
  await page.getByRole("button", { name: "Get recommendations" }).click();
  await expect(page.getByRole("status")).toHaveText("0 recommendations found.");
  await expect(page.getByText("No available courses match a complete interest group.", { exact: false })).toBeVisible();
  await page.route("**/api/electives/recommendations", route => route.fulfill({ json: {
    recommendations: [], mode: "baseline", providerStatus: "not_needed", truncated: false,
    catalogueCount: 5, studentMajor: null, majorStatus: "missing",
  } }));
  await page.getByRole("button", { name: "Get recommendations" }).click();
  await expect(page.getByRole("status")).toHaveText("0 recommendations found.");
  await expect(page.getByText("AI assistance is not configured.", { exact: false })).toHaveCount(0);
});
test("AI-assisted explanations are identified while course facts remain visible", async ({ page }) => {
  await login(page, "recommendations-ai@mail.aub.edu");
  await page.goto("/electives/preferences"); await openPersonalization(page);
  await page.getByLabel("Interests", { exact: true }).fill("computing");
  await page.getByLabel("Academic goals", { exact: true }).fill("programming");
  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect(page.getByRole("status")).toHaveText("Preferences saved.");
  let expectedCourse: { code: string; name: string; prerequisite_status: string } | undefined;
  // The test server supplies synthetic catalogue data; no external AI is called.
  await page.route("**/api/electives/recommendations", async route => {
    const response = await route.fetch();
    const baseline = await response.json();
    expectedCourse = baseline.recommendations[0];
    await route.fulfill({ response, json: { ...baseline, mode: "provider", providerStatus: "available" } });
  });
  await page.getByRole("link", { name: "View elective recommendations →" }).click();
  await page.getByRole("button", { name: "Get recommendations" }).click();
  await expect(page.getByRole("status")).toHaveText("20 recommendations found.");
  await expect(page.getByText("AI-assisted explanations for catalogue-matched courses.", { exact: true })).toBeVisible();
  await expect(page.getByText("AI assistance is not configured.", { exact: false })).toHaveCount(0);
  expect(expectedCourse).toBeDefined();
  await expect(page.getByRole("link", { name: `${expectedCourse!.code} · ${expectedCourse!.name}`, exact: true })).toBeVisible();
  await expect(page.locator("article").first()).toContainText(`Prerequisites: ${expectedCourse!.prerequisite_status}`);
  await page.route("**/api/electives/analysis", async route => {
    const response = await route.fetch();
    const data = await response.json();
    const claim = (index: number, summary: string) => ({ summary, uncertainty: "Only three published reviews were sampled.", claims: [{
      review_id: data.sample.reviews[index].id, quote: data.sample.reviews[index].body, observation: summary,
    }] });
    await route.fulfill({ response, json: { sample: data.sample, analysis: {
      status: "available", defender: claim(0, "A reviewer valued the useful projects."),
      prosecutor: claim(1, "A reviewer reported a heavy workload."),
      judge: claim(2, "Benefits and workload concerns should be considered together."),
    } } });
  });
  const first = page.locator("article").first();
  await first.getByRole("button", { name: "Explore review evidence" }).click();
  const analysis = first.getByRole("region", { name: "AI review analysis", exact: true });
  await expect(analysis).toBeVisible();
  for (const name of ["Defender · benefits", "Prosecutor · drawbacks", "Judge · balanced assessment"]) {
    await expect(analysis.getByRole("heading", { name, exact: true })).toBeVisible();
  }
  await expect(analysis).toContainText("This is an AI interpretation of the published reviews.");
  await expect(analysis).toContainText("Clear explanations and useful projects.");
  await expect(analysis.getByRole("link", { name: "Read cited review" })).toHaveCount(3);
  await expect(analysis.getByRole("link", { name: "Read cited review" }).first()).toHaveAttribute("href", /#review-40000000-0000-4000-8000-000000000001$/);
  await page.setViewportSize({ width: 375, height: 812 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "Get recommendations" }).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Open Profile" })).toBeFocused();
  await first.screenshot({ path: test.info().outputPath("ai-assisted-analysis.png") });
});

async function openPersonalization(page: import("@playwright/test").Page) {
  const panel = page.locator("details").filter({has: page.locator("summary", {hasText: "Personalize recommendations (optional)"})});
  await page.waitForURL(/\/electives\/preferences$/);
  await panel.waitFor({state:"attached"});
  if (await panel.getAttribute("open") === null) await panel.locator("summary").click();
}
