import { describe, expect, it } from "vitest";
import { conflictKey, parseCalendarView, planCalendar, planToday, weekEntries, type CalendarEntry } from "./calendar";
import { calendarSlots, detectConflicts } from "./conflicts";
import { FIXTURE_PLAN } from "./fixtures";
import { beirutNow, nextText, nowText, todayAgenda } from "./today";
import type { PlanDetails } from "./types";

// Runs under TZ=UTC and TZ=Asia/Beirut (vitest.config.mts): Today is Beirut's day either way.

const entry = (label: string, start: number | null, end: number | null, extra: Partial<CalendarEntry> = {}): CalendarEntry => ({
  key: label,
  kind: "class",
  label,
  href: "#",
  date: "2027-02-16",
  start_minute: start,
  end_minute: end,
  conflict: false,
  ...extra,
});

describe("beirutNow", () => {
  it("reads Beirut's date and minute whatever the server's zone", () => {
    // 21:30 UTC on 15 Feb is 23:30 in Beirut (UTC+2, winter).
    expect(beirutNow(new Date("2027-02-15T21:30:00Z"))).toEqual({ date: "2027-02-15", minute: 23 * 60 + 30 });
    // 22:30 UTC is already the next day in Beirut.
    expect(beirutNow(new Date("2027-02-15T22:30:00Z"))).toEqual({ date: "2027-02-16", minute: 30 });
    // Summer time (UTC+3) after Beirut's spring change on 28 Mar 2027.
    expect(beirutNow(new Date("2027-04-01T06:00:00Z"))).toEqual({ date: "2027-04-01", minute: 9 * 60 });
  });
});

describe("todayAgenda", () => {
  const day = [
    entry("Lab report due", null, null, { kind: "item" }),
    entry("MATH 202", 11 * 60, 12 * 60 + 15),
    entry("Robotics club talk", 11 * 60 + 30, 12 * 60 + 30, { kind: "event", conflict: true }),
    entry("CMPS 202", 9 * 60, 10 * 60 + 15),
    entry("Study group", 16 * 60, 17 * 60, { kind: "item" }),
  ];

  it("lists all-day entries first, then the timed ones in time order", () => {
    expect(todayAgenda(day, 0).entries.map((item) => item.label)).toEqual([
      "Lab report due",
      "CMPS 202",
      "MATH 202",
      "Robotics club talk",
      "Study group",
    ]);
  });

  it("says what is on now and what comes next, keeping conflict marks", () => {
    const agenda = todayAgenda(day, 11 * 60 + 45);
    expect(agenda.now.map((item) => item.label)).toEqual(["MATH 202", "Robotics club talk"]);
    expect(agenda.now[1].conflict).toBe(true);
    expect(agenda.next?.label).toBe("Study group");
    expect(nextText(agenda.next!)).toBe("Next: Study group at 16:00");
    expect(nowText(agenda.now[0])).toBe("MATH 202 until 12:15");
    expect(agenda.over).toBe(false);
  });

  it("before the day starts, nothing is on and the first entry is next", () => {
    const agenda = todayAgenda(day, 8 * 60);
    expect(agenda.now).toEqual([]);
    expect(agenda.next?.label).toBe("CMPS 202");
  });

  it("treats an entry's end as over and its start as under way", () => {
    expect(todayAgenda(day, 10 * 60 + 15).now).toEqual([]);
    expect(todayAgenda(day, 9 * 60).now.map((item) => item.label)).toEqual(["CMPS 202"]);
  });

  it("has no Next once everything has started, and is over once everything has ended", () => {
    expect(todayAgenda(day, 16 * 60 + 30).next).toBeNull();
    expect(todayAgenda(day, 16 * 60 + 30).over).toBe(false);
    expect(todayAgenda(day, 17 * 60).over).toBe(true);
  });

  it("is empty for an empty day, and never 'over' with only all-day entries", () => {
    expect(todayAgenda([], 600)).toEqual({ entries: [], now: [], next: null, over: false });
    expect(todayAgenda([entry("Holiday", null, null, { kind: "item" })], 1439).over).toBe(false);
  });
});

describe("the Today view's data", () => {
  // FIX 201 and FIX 202 overlap on Mondays; 15 Feb 2027 is a Monday.
  const plan: PlanDetails = { ...FIXTURE_PLAN, items: [] };
  const report = detectConflicts({ ...plan, events: [] });

  it("is the week view's own day, with the same names and conflict marks", () => {
    const today = planToday({ plan, events: [], report, today: "2027-02-15" });
    const week = weekEntries({ plan, events: [], slots: calendarSlots({ ...plan, events: [] }), report, monday: "2027-02-15" });
    expect(today).toEqual(week[0]);
    expect(today.filter((item) => item.conflict).map((item) => item.label).sort()).toEqual(["FIX 201", "FIX 202"]);
  });

  it("marks typed class times as tentative", () => {
    const today = planToday({ plan, events: [], report, today: "2027-02-15" });
    expect(today.every((item) => item.tentative)).toBe(true);
  });

  it("reads ?view=today and falls back to the week", () => {
    expect(parseCalendarView("today")).toBe("today");
    expect(parseCalendarView(["today", "week"])).toBe("today");
    expect(parseCalendarView("month")).toBe("week");
    expect(parseCalendarView(undefined)).toBe("week");
  });

  it("gives the page every week it can show, so weeks switch without a round trip", () => {
    const calendar = planCalendar({ plan, events: [], report, week: "2027-02-17", today: "2026-11-29" });
    expect(calendar.monday).toBe("2027-02-15");
    expect(calendar.weeks[0].monday).toBe(calendar.range.first);
    expect(calendar.weeks.at(-1)?.monday).toBe(calendar.range.last);
    expect(calendar.weeks.every((week, index) => index === 0 || week.monday > calendar.weeks[index - 1].monday)).toBe(true);
    const shown = calendar.weeks.find((week) => week.monday === "2027-02-15");
    expect(shown?.title).toBe("15–21 Feb 2027");
    expect(shown?.classWeek).toBe("Week 6 of classes");
    expect(shown?.days).toEqual(calendar.days);
  });

  it("groups each class by its section, or by its course when the times were typed", () => {
    const sectioned: PlanDetails = {
      ...plan,
      courses: plan.courses.map((planned, index) =>
        index === 0 ? { ...planned, meetings: planned.meetings.map((meeting) => ({ ...meeting, source: "resis" as const, crn: "90012" })) } : planned,
      ),
    };
    const monday = planToday({ plan: sectioned, events: [], report: detectConflicts({ ...sectioned, events: [] }), today: "2027-02-15" });
    expect(monday.find((item) => item.label === "FIX 201")?.group).toBe("section:90012");
    expect(monday.find((item) => item.label === "FIX 202")?.group).toBe(`course:${plan.courses[1].plan_course_id}`);
  });

  it("gives each conflict a key that doesn't depend on side order", () => {
    const [conflict] = report.conflicts;
    expect(conflictKey(conflict)).toBe(conflictKey({ ...conflict, sides: [conflict.sides[1], conflict.sides[0]] }));
  });
});
