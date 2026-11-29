import { expect, test, type Page } from "@playwright/test";

// SCRUM-302: the assistant page's states, against the mocked Supabase. The
// assistant API itself is stubbed per test, so these cover the interface
// (examples, retry, timeout wording, privacy note, accessible links) and not
// the retrieval, which tests/api/campus-assistant*.test.ts already cover.
const student = "assistant-ui@mail.aub.edu";

async function openAssistant(page: Page, email = student) {
  await page.goto("/login");
  await page.getByLabel("University email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("test-verified-password");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/\/home$/, { timeout: 20_000 });
  await page.goto("/assistant");
  await expect(page.getByRole("heading", { name: "Campus assistant", exact: true })).toBeVisible();
}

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

test("a first visit offers example questions that fill the question box", async ({ page }) => {
  await openAssistant(page);
  await expect(page.getByRole("heading", { name: /Try one of these/ })).toBeVisible();
  await page.getByRole("button", { name: "How do I request a transcript?", exact: true }).click();
  const box = page.getByLabel("Your question", { exact: true });
  await expect(box).toHaveValue("How do I request a transcript?");
  await expect(box).toBeFocused();
});

test("the privacy note explains what is and is not used", async ({ page }) => {
  await openAssistant(page);
  await page.getByText("How your questions are used", { exact: true }).click();
  await expect(page.getByText(/kept in this browser tab only/)).toBeVisible();
  await expect(page.getByText(/your own CampusConnect data, and only yours/)).toBeVisible();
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

  await page.getByLabel("Your question", { exact: true }).fill("How do I request a transcript?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("The assistant is unavailable right now");
  await expect(page.getByLabel("Your question", { exact: true })).toHaveValue("How do I request a transcript?");

  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByText("Request it from the Registrar.")).toBeVisible();
  await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
  expect(calls).toBe(2);
});

test("source links say they open a new tab and show where the source came from", async ({ page }) => {
  await openAssistant(page);
  await page.route("**/api/campus-assistant", (route) => route.fulfill({ json: answer }));
  await page.getByLabel("Your question", { exact: true }).fill("How do I request a transcript?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();

  await page.getByRole("region", {name:"Answer 1"}).locator("summary").filter({hasText:/Sources/}).click();
  const link = page.getByRole("link", { name: "Transcript requests (opens in a new tab)" });
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", /noopener/);
  await expect(page.getByText(/AUB Registrar, retrieved/)).toBeVisible();
  await expect(page.getByRole("region", { name: "Answer 1" })).toBeVisible();
});

test.describe("on a 360px phone", () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test("the page fits and its controls are touch-sized", async ({ page }) => {
    await openAssistant(page);
    await page.getByLabel("Your question", { exact: true }).fill("How do I request a transcript?");

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    for (const name of ["Ask", "How do I register for courses?"]) {
      const box = await page.getByRole("button", { name, exact: true }).boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }
  });
});

test("one in-flight request, preserved draft and unchanged bounded follow-up payload",async({page})=>{
 await openAssistant(page);
 let calls=0;const payloads:Record<string,unknown>[]=[];let release!:()=>void;
 const gate=new Promise<void>(resolve=>{release=resolve;});
 await page.route("**/api/campus-assistant",async route=>{
  calls++;payloads.push(route.request().postDataJSON());
  if(calls===1)await gate;
  await route.fulfill({json:answer});
 });
 await page.getByRole("button",{name:"How do I request a transcript?",exact:true}).click();
 expect(calls).toBe(0);
 const input=page.getByLabel("Your question",{exact:true});
 await page.getByRole("button",{name:"Ask",exact:true}).click();
 await expect(page.getByRole("button",{name:"Stop",exact:true})).toBeVisible();
 await input.press("Control+Enter");await input.press("Control+Enter");
 await input.fill("What about my semester plan?");
 release();
 await expect(page.getByRole("region",{name:"Answer 1"})).toBeVisible();
 expect(calls).toBe(1);
 await expect(page.getByLabel("Ask a follow-up",{exact:true})).toHaveValue("What about my semester plan?");
 await page.getByRole("button",{name:"Ask",exact:true}).click();
 await expect(page.getByRole("region",{name:"Answer 2"})).toBeVisible();
 expect(calls).toBe(2);
 expect(payloads[0]).toEqual({question:"How do I request a transcript?",history:[]});
 expect(payloads[1]).toEqual({question:"What about my semester plan?",history:[{question:"How do I request a transcript?",answer:answer.answer}]});
 await page.reload();await expect(page.getByRole("region",{name:"Answer 2"})).toBeVisible();
 expect(calls).toBe(2);
 await page.getByRole("region",{name:"Answer 1"}).locator("summary").click();
 await page.getByText("How your questions are used",{exact:true}).click();
 expect(calls).toBe(2);
 await page.getByRole("button",{name:"New conversation",exact:true}).click();
 await expect(page.getByRole("region",{name:"Answer 1"})).toHaveCount(0);
 await expect(page.getByLabel("Your question",{exact:true})).toBeFocused();
 await page.reload();await expect(page.getByRole("heading",{name:/Try one of these/})).toBeVisible();
 expect(calls).toBe(2);
});

test("stop keeps the draft, ignores a late answer and allows an explicit retry",async({page})=>{
 await openAssistant(page);let calls=0;let release!:()=>void;
 const gate=new Promise<void>(resolve=>{release=resolve;});
 await page.route("**/api/campus-assistant",async route=>{calls++;if(calls===1)await gate;await route.fulfill({json:answer}).catch(()=>{});});
 await page.getByLabel("Your question",{exact:true}).fill("How do I request a transcript?");
 await page.getByRole("button",{name:"Ask",exact:true}).click();await expect.poll(()=>calls).toBe(1);
 await page.getByRole("button",{name:"Stop",exact:true}).click();
 await expect(page.getByRole("status")).toContainText("Stopped waiting");
 expect(calls).toBe(1);
 await expect(page.getByLabel("Your question",{exact:true})).toBeFocused();
 await expect(page.getByLabel("Your question",{exact:true})).toHaveValue("How do I request a transcript?");
 release();
 await expect(page.getByRole("region",{name:"Answer 1"})).toHaveCount(0);
 await page.getByRole("button",{name:"Ask",exact:true}).click();
 await expect(page.getByRole("region",{name:"Answer 1"})).toBeVisible();expect(calls).toBe(2);
});

test("readable lists, visible uncertainty and safe sources",async({page})=>{
 await openAssistant(page);
 await page.route("**/api/campus-assistant",route=>route.fulfill({json:{...answer,answer:"Steps to try:\n\n1. Contact the Registrar.\n3. Check your request.\n\n- Keep the reference number.\n- <script>alert('unsafe')</script>",insufficient_evidence:true,citations:[...answer.citations,{chunk_id:"bad",title:"Unsafe",url:"javascript:alert(1)",retrieved_at:null}]}}));
 await page.getByLabel("Your question",{exact:true}).fill("How do I request a transcript?");await page.getByRole("button",{name:"Ask",exact:true}).click();
 const region=page.getByRole("region",{name:"Answer 1"});
 await expect(region.getByRole("heading",{name:"No supporting source found",exact:true})).toBeVisible();
 await expect(region.locator("ol > li")).toHaveCount(3); // Two steps plus one citation.
 await expect(region.locator("ol").first().locator("li").last()).toHaveAttribute("value","3");
 await expect(region.getByText("<script>alert('unsafe')</script>",{exact:true})).toBeVisible();
 await expect(region.locator("script")).toHaveCount(0);
 await region.locator("summary").click();await expect(region.getByRole("link",{name:/Unsafe/})).toHaveCount(0);
});

test("malformed responses show a retry without losing the question",async({page})=>{
 await openAssistant(page);
 await page.route("**/api/campus-assistant",route=>route.fulfill({json:{answer:"",citations:[]}}));
 await page.getByLabel("Your question",{exact:true}).fill("How do I register?");await page.getByRole("button",{name:"Ask",exact:true}).click();
 await expect(page.locator("main").getByRole("alert")).toContainText("Something went wrong");
 await expect(page.getByLabel("Your question",{exact:true})).toHaveValue("How do I register?");
});

test("welcome and answers fit phone, tablet and desktop",async({page})=>{
 await openAssistant(page);
 for(const width of [360,768,1440]){
  await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:`/tmp/assistant-welcome-${width}.png`,caret:"initial"});
 }
 await page.route("**/api/campus-assistant",route=>route.fulfill({json:{...answer,answer:"You can request a transcript through the Registrar.\n\n1. Open the request form.\n2. Follow the Registrar’s instructions.\n\nCheck the source for current fees and processing times."}}));
 await page.getByLabel("Your question",{exact:true}).fill("How do I request a transcript?");await page.getByRole("button",{name:"Ask",exact:true}).click();await expect(page.getByRole("region",{name:"Answer 1"})).toBeVisible();
 for(const width of [360,768,1440]){
  await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await expect(page.getByLabel("Ask a follow-up",{exact:true})).toBeVisible();
  await page.screenshot({path:`/tmp/assistant-answer-${width}.png`,caret:"initial"});
 }
});

test("saved conversations stay with their signed-in account on a shared browser tab",async({page})=>{
 await openAssistant(page);let calls=0;
 await page.route("**/api/campus-assistant",route=>{calls++;return route.fulfill({json:{...answer,answer:"An answer saved for the first student."}});});
 await page.getByLabel("Your question",{exact:true}).fill("What is in my saved plan?");await page.getByRole("button",{name:"Ask",exact:true}).click();
 await expect(page.getByText("An answer saved for the first student.",{exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Menu",exact:true}).click();await page.getByRole("banner").getByRole("button",{name:"Log out",exact:true}).click();
 await expect(page).toHaveURL("http://127.0.0.1:3100/");
 await openAssistant(page,"assistant-ui-other@mail.aub.edu");
 await expect(page.getByRole("region",{name:"Answer 1"})).toHaveCount(0);
 await expect(page.getByRole("heading",{name:/Try one of these/})).toBeVisible();expect(calls).toBe(1);
});

test("timeout keeps the draft and does not automatically retry",async({page})=>{
 await openAssistant(page);await page.clock.install();let calls=0;let release!:()=>void;
 const gate=new Promise<void>(resolve=>{release=resolve;});
 await page.route("**/api/campus-assistant",async route=>{calls++;await gate;await route.fulfill({json:answer}).catch(()=>{});});
 await page.getByLabel("Your question",{exact:true}).fill("How do I request a transcript?");await page.getByRole("button",{name:"Ask",exact:true}).click();await expect.poll(()=>calls).toBe(1);
 await page.clock.fastForward(45001);
 await expect(page.locator("main").getByRole("alert")).toContainText("took too long");
 await expect(page.getByLabel("Your question",{exact:true})).toHaveValue("How do I request a transcript?");
 expect(calls).toBe(1);release();
});

test("restored long chats render only 20 turns and send only the API's bounded history",async({page})=>{
 await openAssistant(page);let calls=0;let payload:{history:{question:string;answer:string}[]}|undefined;
 const turns=Array.from({length:27},(_,i)=>({question:`Saved question ${i}`,answer:{answer:"a".repeat(900),citations:[],insufficient_evidence:false}}));
 await page.evaluate(turns=>sessionStorage.setItem("campus-assistant-conversation:00000000-0000-4000-8000-00000000050a",JSON.stringify(turns)),turns);
 await page.reload();await expect(page.getByRole("region",{name:"Answer 20",exact:true})).toBeAttached();
 await expect(page.getByRole("region",{name:"Answer 21",exact:true})).toHaveCount(0);
 await page.route("**/api/campus-assistant",route=>{calls++;payload=route.request().postDataJSON();return route.fulfill({json:answer});});
 await page.getByLabel("Ask a follow-up",{exact:true}).fill("What should I do next?");await page.getByRole("button",{name:"Ask",exact:true}).click();
 await expect(page.getByRole("log",{name:"Conversation"})).toContainText(answer.answer);
 expect(calls).toBe(1);expect(payload?.history).toHaveLength(3);
 expect(payload?.history.map(turn=>turn.question)).toEqual(["Saved question 24","Saved question 25","Saved question 26"]);
 expect(payload?.history.every(turn=>turn.answer.length === 600)).toBe(true);
});
