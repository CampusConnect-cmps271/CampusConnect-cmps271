import {expect,test} from "@playwright/test";

async function login(page:import("@playwright/test").Page) {
 await page.goto("/login");await page.getByLabel("University email",{exact:true}).fill("courses-student@mail.aub.edu");
 await page.getByLabel("Password",{exact:true}).fill("test-verified-password");await page.getByRole("button",{name:"Log in",exact:true}).click();await expect(page).toHaveURL(/\/home$/);
}
test("search starts simply and keyboard users can reveal optional filters",async({page})=>{
 await login(page);await page.goto("/courses");
 await expect(page.getByLabel("Course name or code",{exact:true})).toBeVisible();
 await expect(page.getByLabel("Semester",{exact:true})).toBeVisible();
 await expect(page.getByLabel("Department",{exact:true})).not.toBeVisible();
 const more=page.locator("summary").filter({hasText:/^More filters/});await more.focus();await more.press("Enter");
 await expect(page.getByLabel("Department",{exact:true})).toBeVisible();
 await page.getByLabel("Department",{exact:true}).selectOption("Mathematics");await page.getByRole("button",{name:"Search courses",exact:true}).click();
 await expect(page.getByRole("status")).toContainText("2 courses found");
 await expect(page.getByRole("navigation",{name:"Active course filters"})).toContainText("Mathematics");
 await page.getByRole("link",{name:"Remove department filter",exact:true}).click();
 await expect(page.getByRole("status")).toContainText("32 courses found");
 await expect(page.getByLabel("Department",{exact:true})).not.toBeVisible();
});
test("remove one filter while keeping semester, zero credits, search and selected courses",async({page})=>{
 await login(page);await page.goto("/courses?q=CMPS&department=Computer+Science&semester=202720&creditsMin=0&page=2&compare=CMPS101");
 await page.getByRole("link",{name:"Remove department filter",exact:true}).click();
 await expect(page).toHaveURL(url=>!url.searchParams.has("department"));
 const params=new URL(page.url()).searchParams;
 expect(params.get("q")).toBe("CMPS");expect(params.get("semester")).toBe("202720");expect(params.get("creditsMin")).toBe("0");expect(params.getAll("compare")).toEqual(["CMPS 101"]);expect(params.has("department")).toBe(false);expect(params.has("page")).toBe(false);
 await page.getByRole("link",{name:"Remove minimum credits filter",exact:true}).click();
 await expect(page.getByRole("navigation",{name:"Active course filters"})).toContainText("Spring 2026-2027");
 await page.getByRole("link",{name:"View course CMPS 240",exact:true}).click();
 await page.getByLabel("Course facts",{exact:true}).getByRole("link",{name:"Computer Science",exact:true}).click();
 await expect(page).toHaveURL(url=>url.pathname === "/courses" && url.searchParams.get("department") === "Computer Science");
 expect(new URL(page.url()).searchParams.get("semester")).toBe("202720");
 expect(new URL(page.url()).searchParams.getAll("compare")).toEqual(["CMPS 101"]);
});
test("course details offer clear sections, prerequisites and schedule actions at every screen size",async({page})=>{
 await login(page);await page.goto("/courses/CMPS-240?semester=202720");
 await expect(page.getByLabel("Course facts",{exact:true})).toContainText("3 credits");
 await page.getByRole("navigation",{name:"Course sections",exact:true}).getByRole("link",{name:"Prerequisites",exact:true}).click();await expect(page).toHaveURL(/#course-prerequisites$/);
 await expect(page.getByRole("region",{name:"Prerequisites",exact:true})).toContainText("Instructor consent may also be required");
 await page.getByRole("link",{name:"View sections and times",exact:true}).click();await expect(page).toHaveURL(/#course-offerings$/);
 const schedule=page.getByRole("link",{name:"Add course to schedule for Spring 2026-2027",exact:true});await expect(schedule).toHaveAttribute("href",/\/electives\/schedule\?course=.*&semester=202720/);
 for(const width of [360,768,1440]){
  await page.setViewportSize({width,height:1000});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:`/tmp/scrum-299-detail-${width}.png`,fullPage:true,caret:"initial"});
 }
 await schedule.click();await expect(page.getByRole("heading",{name:"Add elective to your schedule",exact:true})).toBeVisible();
});

test("a missing catalogue has a distinct state and course pages render the skip-link target",async({page})=>{
 await page.goto("/login");await page.getByLabel("University email",{exact:true}).fill("courses-empty@mail.aub.edu");
 await page.getByLabel("Password",{exact:true}).fill("test-verified-password");await page.getByRole("button",{name:"Log in",exact:true}).click();await expect(page).toHaveURL(/\/home$/);
 await page.goto("/courses");
 await expect(page.getByRole("heading",{name:"No courses available yet",exact:true})).toBeVisible();
 await expect(page.getByText("The course catalogue has no imported courses to browse yet. Please check back later.")).toBeVisible();
 await expect(page.getByRole("link",{name:"Back to campus home",exact:true})).toHaveAttribute("href","/home");
 await expect(page.locator("main#main-content")).toHaveCount(1);
 await page.goto("/courses?q=unknown");await expect(page.getByRole("heading",{name:"No courses found",exact:true})).toBeVisible();
});

// Known pre-existing limitation: loading.tsx streams hidden course content that
// needs React completion scripts. See docs/COURSE_DISCOVERY.md; do not hide this
// by changing the test user agent to a bot.
test.fixme("optional filters and removable chips work without JavaScript",async({page,browser})=>{
 await login(page);
 const context=await browser.newContext({javaScriptEnabled:false,storageState:await page.context().storageState()});
 const native=await context.newPage();await native.goto("/courses?semester=202720");
 await native.locator("summary").filter({hasText:/^More filters/}).click();
 await native.getByLabel("Department",{exact:true}).selectOption("Computer Science");
 await native.getByRole("button",{name:"Search courses",exact:true}).click();
 await expect(native.getByRole("status")).toContainText("1 course found");
 await native.getByRole("link",{name:"Remove department filter",exact:true}).click();
 await expect(native).toHaveURL(url=>url.searchParams.get("semester") === "202720" && !url.searchParams.has("department"));
 await expect(native.locator("main#main-content")).toHaveCount(1);
 await context.close();
});
