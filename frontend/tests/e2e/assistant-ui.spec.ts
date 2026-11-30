import { expect, test, type Page } from "@playwright/test";

// SCRUM-302: the assistant page's states, against the mocked Supabase. The
// assistant API itself is stubbed per test, so these cover the interface
// (suggested questions, retry, timeout wording, accessible links, saved chat)
// and not the retrieval, which tests/api/campus-assistant*.test.ts already cover.
const student = "assistant-ui@mail.aub.edu";

async function openAssistant(page: Page, email = student) {
  await page.goto("/login");
  await page.getByLabel("University email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("test-verified-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/home$/, { timeout: 20_000 });
  await page.goto("/assistant");
  await expect(page.getByLabel("Ask a question about AUB", { exact: true })).toBeVisible();
}

const box = (page: Page) => page.getByLabel("Ask a question about AUB", { exact: true });
const send = (page: Page) => page.getByRole("button", { name: "Send question", exact: true });
const answerOf = (page: Page, number: number) => page.getByRole("article", { name: `Answer ${number}`, exact: true });

const answer = {
  answer: "Request it from the Registrar.",
  insufficient_evidence: false,
  citations: [
    {
      chunk_id: "c1",
      title: "Transcript requests",
      url: "https://www.aub.edu.lb/registrar/Pages/transcripts.aspx",
      retrieved_at: "2026-11-01T00:00:00.000Z",
      source_label: "AUB Registrar",
    },
  ],
};

test("a first visit offers question cards that ask their question when chosen", async ({ page }) => {
  await openAssistant(page);
  await expect(page.getByRole("heading", { name: /What can I help you find/ })).toBeVisible();
  let asked: { question: string; history: unknown[] } | undefined;
  await page.route("**/api/campus-assistant", (route) => {
    asked = route.request().postDataJSON();
    return route.fulfill({ json: answer });
  });
  await page.getByRole("region", { name: "Suggested questions" }).getByRole("button", { name: /How can I request a transcript\?/ }).click();
  await expect(answerOf(page, 1)).toContainText("Request it from the Registrar.");
  expect(asked).toEqual({ question: "How can I request a transcript?", history: [] });
  // A card leaves the box alone.
  await expect(box(page)).toHaveValue("");
});

test("a failed answer keeps the question and offers Try again, which then succeeds", async ({ page }) => {
  await openAssistant(page);
  let calls = 0;
  await page.route("**/api/campus-assistant", (route) => {
    calls += 1;
    return calls === 1
      ? route.fulfill({ status: 503, json: { message: "The assistant is unavailable right now. Please try again later." } })
      : route.fulfill({ json: answer });
  });

  await box(page).fill("How do I request a transcript?");
  await send(page).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("The assistant is unavailable right now");
  await expect(box(page)).toHaveValue("How do I request a transcript?");

  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByText("Request it from the Registrar.")).toBeVisible();
  await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
  expect(calls).toBe(2);
});

test("source links say they open a new tab and show where the source came from", async ({ page }) => {
  await openAssistant(page);
  await page.route("**/api/campus-assistant", (route) => route.fulfill({ json: answer }));
  await box(page).fill("How do I request a transcript?");
  await send(page).click();

  const link = answerOf(page, 1).getByRole("link", { name: /Transcript requests.*opens in a new tab/ });
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", /noopener/);
  await expect(link).toContainText("AUB Registrar, retrieved");
});

test.describe("on a 360px phone", () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test("the page fits and its controls are touch-sized", async ({ page }) => {
    await openAssistant(page);
    await box(page).fill("How do I request a transcript?");

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    const controls = [
      send(page),
      page.getByRole("region", { name: "Suggested questions" }).getByRole("button", { name: /How do I register|When is the course drop deadline/ }).first(),
    ];
    for (const control of controls) {
      const rect = await control.boundingBox();
      expect(rect?.height).toBeGreaterThanOrEqual(44);
    }
  });
});

test("one request at a time, a preserved draft and an unchanged bounded follow-up payload", async ({ page }) => {
  await openAssistant(page);
  let calls = 0;
  const payloads: Record<string, unknown>[] = [];
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/campus-assistant", async (route) => {
    calls++;
    payloads.push(route.request().postDataJSON());
    if (calls === 1) await gate;
    await route.fulfill({ json: answer });
  });

  await box(page).fill("How do I request a transcript?");
  await box(page).press("Enter");
  await expect.poll(() => calls).toBe(1);
  // While it waits, Enter does not send again and what is typed stays.
  await box(page).fill("What about my semester plan?");
  await box(page).press("Enter");
  await box(page).press("Enter");
  release();
  await expect(answerOf(page, 1)).toBeVisible();
  expect(calls).toBe(1);
  await expect(box(page)).toHaveValue("What about my semester plan?");

  await send(page).click();
  await expect(answerOf(page, 2)).toBeVisible();
  expect(calls).toBe(2);
  expect(payloads[0]).toEqual({ question: "How do I request a transcript?", history: [] });
  expect(payloads[1]).toEqual({
    question: "What about my semester plan?",
    history: [{ question: "How do I request a transcript?", answer: answer.answer }],
  });

  // The chat survives a reload without asking again, and New chat starts over.
  await page.reload();
  await expect(answerOf(page, 2)).toBeVisible();
  expect(calls).toBe(2);
  await page.getByRole("button", { name: "New chat", exact: true }).click();
  await expect(answerOf(page, 1)).toHaveCount(0);
  await expect(box(page)).toBeFocused();
  await page.reload();
  await expect(page.getByRole("heading", { name: /What can I help you find/ })).toBeVisible();
  expect(calls).toBe(2);
});

test("Shift+Enter adds a line and does not ask", async ({ page }) => {
  await openAssistant(page);
  let calls = 0;
  await page.route("**/api/campus-assistant", (route) => {
    calls++;
    return route.fulfill({ json: answer });
  });
  await box(page).fill("How do I request");
  await box(page).press("Shift+Enter");
  await box(page).pressSequentially("a transcript?");
  await expect(box(page)).toHaveValue("How do I request\na transcript?");
  expect(calls).toBe(0);
});

test("no supporting source is said plainly, text is never run, and unsafe sources are not links", async ({ page }) => {
  await openAssistant(page);
  await page.route("**/api/campus-assistant", (route) =>
    route.fulfill({
      json: {
        ...answer,
        answer: "Contact the Registrar.\n\n- Keep the reference number.\n- <script>alert('unsafe')</script>",
        insufficient_evidence: true,
        citations: [...answer.citations, { chunk_id: "bad", title: "Unsafe", url: "javascript:alert(1)", retrieved_at: null }],
      },
    }),
  );
  await box(page).fill("How do I request a transcript?");
  await send(page).click();
  const region = answerOf(page, 1);
  await expect(region.getByText("No supporting source found", { exact: true })).toBeVisible();
  await expect(region.getByText(/<script>alert\('unsafe'\)<\/script>/)).toBeVisible();
  await expect(region.locator("script")).toHaveCount(0);
  await expect(region.getByRole("link", { name: /Unsafe/ })).toHaveCount(0);
  await expect(region.getByRole("link", { name: /Open the AUB website/ })).toHaveAttribute("href", "https://www.aub.edu.lb");
});

test("malformed responses show a retry without losing the question", async ({ page }) => {
  await openAssistant(page);
  await page.route("**/api/campus-assistant", (route) => route.fulfill({ json: { answer: "", citations: [] } }));
  await box(page).fill("How do I register?");
  await send(page).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("Something went wrong");
  await expect(box(page)).toHaveValue("How do I register?");
  await expect(page.getByRole("button", { name: "Try again", exact: true })).toBeVisible();
});

test("Stop cancels the wait and keeps the question", async ({ page }) => {
  await openAssistant(page);
  // A request that never answers, so the Stop button is what ends it.
  await page.route("**/api/campus-assistant", () => {});
  await box(page).fill("How do I register?");
  await send(page).click();
  await page.getByRole("button", { name: "Stop", exact: true }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("Stopped");
  await expect(box(page)).toHaveValue("How do I register?");
  await expect(send(page)).toBeVisible();
});

test("welcome and answers fit phone, tablet and desktop", async ({ page }) => {
  await openAssistant(page);
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.route("**/api/campus-assistant", (route) =>
    route.fulfill({
      json: {
        ...answer,
        answer: "You can request a transcript through the Registrar.\n\n1. Open the request form.\n2. Follow the Registrar’s instructions.\n\nCheck the source for current fees and processing times.",
      },
    }),
  );
  await box(page).fill("How do I request a transcript?");
  await send(page).click();
  await expect(answerOf(page, 1)).toBeVisible();
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(box(page)).toBeVisible();
  }
});

test("saved conversations stay with their signed-in account on a shared browser tab", async ({ page }) => {
  await openAssistant(page);
  let calls = 0;
  await page.route("**/api/campus-assistant", (route) => {
    calls++;
    return route.fulfill({ json: { ...answer, answer: "An answer saved for the first student." } });
  });
  await box(page).fill("What is in my saved plan?");
  await send(page).click();
  await expect(page.getByText("An answer saved for the first student.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("banner").getByRole("button", { name: "Log out", exact: true }).click();
  await expect(page).toHaveURL("http://127.0.0.1:3100/");
  await openAssistant(page, "assistant-ui-other@mail.aub.edu");
  await expect(answerOf(page, 1)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /What can I help you find/ })).toBeVisible();
  expect(calls).toBe(1);
});

test("timeout keeps the draft and does not automatically retry", async ({ page }) => {
  await openAssistant(page);
  await page.clock.install();
  let calls = 0;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/campus-assistant", async (route) => {
    calls++;
    await gate;
    await route.fulfill({ json: answer }).catch(() => {});
  });
  await box(page).fill("How do I request a transcript?");
  await send(page).click();
  await expect.poll(() => calls).toBe(1);
  await page.clock.fastForward(45001);
  await expect(page.locator("main").getByRole("alert")).toContainText("took too long");
  await expect(box(page)).toHaveValue("How do I request a transcript?");
  expect(calls).toBe(1);
  release();
});

test("restored long chats render only 20 turns and send only the API's bounded history", async ({ page }) => {
  await openAssistant(page);
  let calls = 0;
  let payload: { history: { question: string; answer: string }[] } | undefined;
  const turns = Array.from({ length: 27 }, (_, i) => ({
    question: `Saved question ${i}`,
    answer: { answer: "a".repeat(900), citations: [], insufficient_evidence: false },
  }));
  await page.evaluate(
    (saved) => sessionStorage.setItem("campus-assistant-conversation:00000000-0000-4000-8000-00000000050a", JSON.stringify(saved)),
    turns,
  );
  await page.reload();
  await expect(answerOf(page, 20)).toBeAttached();
  await expect(answerOf(page, 21)).toHaveCount(0);
  await page.route("**/api/campus-assistant", (route) => {
    calls++;
    payload = route.request().postDataJSON();
    return route.fulfill({ json: answer });
  });
  await box(page).fill("What should I do next?");
  await send(page).click();
  await expect(page.getByRole("log", { name: "Conversation" })).toContainText(answer.answer);
  expect(calls).toBe(1);
  expect(payload?.history).toHaveLength(3);
  expect(payload?.history.map((turn) => turn.question)).toEqual(["Saved question 24", "Saved question 25", "Saved question 26"]);
  expect(payload?.history.every((turn) => turn.answer.length === 600)).toBe(true);
});
