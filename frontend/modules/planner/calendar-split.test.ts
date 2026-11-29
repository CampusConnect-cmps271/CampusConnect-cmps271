import { describe, expect, it } from "vitest";
import { calendarPlan, calendarWeekLabel, planCalendar, typicalWeek, typicalWeekMonday, weekDates } from "./calendar";
import { classesToCommit, commitStatus, committedTerms, type CommittedClassRow } from "./commit";
import { detectConflicts } from "./conflicts";
import { FIXTURE_PLAN } from "./fixtures";
import type { PlanDetails } from "./types";

// SCRUM-303 follow-up: the planner's typical week and the real calendar.
// Spring 2027's classes start on Wednesday 13 January.
const labels = (day: { label: string }[]) => day.map((entry) => entry.label).sort();

describe("the planner's typical week", () => {
  it("is the first full week of classes, so a mid-week start still shows every weekday", () => {
    expect(typicalWeekMonday(FIXTURE_PLAN)).toBe("2027-01-18");
    const week = typicalWeek(FIXTURE_PLAN, detectConflicts(FIXTURE_PLAN));
    expect(week.title).toBe("A typical week");
    // Monday and Tuesday classes appear, though the term began on a Wednesday.
    expect(labels(week.days[0])).toEqual(["FIX 201", "FIX 202"]);
    expect(labels(week.days[1])).toEqual(["FIX 205"]);
    expect(labels(week.days[2])).toEqual(["FIX 201", "FIX 203"]);
  });

  it("uses the term's own first week when it starts on a Monday, or is too short for a later one", () => {
    expect(typicalWeekMonday({ starts_on: "2027-01-11", ends_on: "2027-04-27" })).toBe("2027-01-11");
    expect(typicalWeekMonday({ starts_on: "2027-06-23", ends_on: "2027-07-02" })).toBe("2027-06-21");
  });

  it("holds classes only, and marks the plan's course clashes", () => {
    const plan: PlanDetails = { ...FIXTURE_PLAN, items: [{ id: "i", course_code: null, title: "Dentist", on_date: "2027-01-18", start_minute: 600, end_minute: 660 }] };
    const week = typicalWeek(plan, detectConflicts(plan));
    expect(week.days.flat().every((entry) => entry.kind === "class")).toBe(true);
    // FIX 201 and FIX 202 overlap on Mondays.
    expect(week.days[0].every((entry) => entry.conflict)).toBe(true);
  });
});

const row = (fields: Partial<CommittedClassRow>): CommittedClassRow => ({
  id: "c-1",
  term: "Spring 2027",
  starts_on: "2027-01-13",
  ends_on: "2027-04-27",
  plan_id: FIXTURE_PLAN.id,
  course_code: "FIX 201",
  course_name: "Fixture course 1",
  section: null,
  crn: null,
  weekday: 1,
  start_minute: 570,
  end_minute: 645,
  timezone: "Asia/Beirut",
  source: "manual",
  ...fields,
});

describe("committing a plan", () => {
  it("copies every class time with its course, and nothing for a course without times", () => {
    const classes = classesToCommit(FIXTURE_PLAN);
    expect(classes).toHaveLength(5);
    expect(classes[0]).toEqual({
      course_code: "FIX 201",
      course_name: "Fixture course 1",
      section: null,
      crn: null,
      weekday: 1,
      start_minute: 570,
      end_minute: 645,
      timezone: "Asia/Beirut",
      source: "manual",
    });
    expect(classes.some((entry) => entry.course_code === "FIX 204")).toBe(false);
  });

  it("says whether the calendar has the plan as it is now, as it was, or not at all", () => {
    const committed = classesToCommit(FIXTURE_PLAN);
    expect(commitStatus(FIXTURE_PLAN, [])).toBe("none");
    expect(commitStatus(FIXTURE_PLAN, null)).toBe("none");
    expect(commitStatus(FIXTURE_PLAN, [...committed].reverse())).toBe("current");
    expect(commitStatus({ courses: FIXTURE_PLAN.courses.slice(1) }, committed)).toBe("changed");
    expect(commitStatus(FIXTURE_PLAN, [...committed.slice(1), { ...committed[0], start_minute: 600 }])).toBe("changed");
  });

  it("reads the calendar's copy back as courses of each term, with their sections", () => {
    const terms = committedTerms([
      row({ id: "c-1", crn: "90021", section: "1" }),
      row({ id: "c-2", weekday: 3, crn: "90021", section: "1" }),
      row({ id: "c-3", course_code: "FIX 205", weekday: 2 }),
      row({ id: "c-4", term: "Fall 2026", starts_on: "2026-08-31", ends_on: "2026-12-11", plan_id: null }),
    ]);
    expect(terms.map((term) => term.term)).toEqual(["Fall 2026", "Spring 2027"]);
    const spring = terms[1];
    expect(spring.courses.map((course) => course.code)).toEqual(["FIX 201", "FIX 205"]);
    expect(spring.courses[0].meetings.map((meeting) => meeting.id)).toEqual(["c-1", "c-2"]);
    expect(spring.courses[0].sections).toEqual([{ crn: "90021", section: "1", semester_id: "" }]);
    expect(terms[0].plan_id).toBeNull();
  });
});

describe("the real calendar", () => {
  const terms = committedTerms(classesToCommit(FIXTURE_PLAN).map((entry, index) => row({ ...entry, id: `c-${index}` })));
  const plan = calendarPlan({
    studentId: FIXTURE_PLAN.student_id,
    terms,
    items: [{ id: "i-dentist", course_code: null, title: "Dentist", on_date: "2027-01-11", start_minute: 600, end_minute: 660 }],
    today: "2027-01-12",
  });
  const report = detectConflicts({ ...plan, events: [] });
  const calendar = planCalendar({ plan, events: [], report, week: "2027-01-11", today: "2027-01-12", label: (monday) => calendarWeekLabel(monday, terms) });

  it("shows a term's classes only from its first day: nothing before a Wednesday start", () => {
    const first = calendar.weeks.find((week) => week.monday === "2027-01-11")!;
    expect(labels(first.days[0])).toEqual(["Dentist"]);
    expect(first.days[1]).toEqual([]);
    expect(labels(first.days[2])).toEqual(["FIX 201", "FIX 203"]);
    expect(first.classWeek).toBe("Week 1 of classes · Spring 2027");

    const second = calendar.weeks.find((week) => week.monday === "2027-01-18")!;
    expect(labels(second.days[0])).toEqual(["FIX 201", "FIX 202"]);
  });

  it("reaches weeks around today even before classes, and has no classes there", () => {
    expect(calendar.weeks[0].monday).toBe("2026-12-14");
    const before = calendar.weeks.find((week) => week.monday === "2026-12-28")!;
    expect(before.days.flat()).toEqual([]);
    expect(before.classWeek).toBe("");
  });

  it("keeps each committed term to its own dates", () => {
    const fall = committedTerms([row({ id: "f-1", term: "Fall 2026", starts_on: "2026-12-01", ends_on: "2026-12-11", weekday: 4 })]);
    const both = calendarPlan({ studentId: FIXTURE_PLAN.student_id, terms: [...fall, ...terms], items: [], today: "2026-12-10" });
    const weeks = planCalendar({ plan: both, events: [], report: detectConflicts({ ...both, events: [] }), week: null, today: "2026-12-10" }).weeks;
    const thursdays = weeks.flatMap((week) => week.days[3].map((entry) => ({ date: weekDates(week.monday)[3], label: entry.label })));
    expect(thursdays.filter((entry) => entry.label === "FIX 201" && entry.date < "2027-01-01")).toEqual([
      { date: "2026-12-03", label: "FIX 201" },
      { date: "2026-12-10", label: "FIX 201" },
    ]);
  });

  it("flags an item that overlaps a committed class", () => {
    const withExam = calendarPlan({
      studentId: FIXTURE_PLAN.student_id,
      terms,
      items: [{ id: "i-exam", course_code: "FIX 202", title: "Exam", on_date: "2027-01-18", start_minute: 600, end_minute: 660 }],
      today: "2027-01-18",
    });
    const checked = detectConflicts({ ...withExam, events: [] });
    expect(checked.conflicts.some((conflict) => conflict.sides.some((side) => side.kind === "item" && side.item_id === "i-exam"))).toBe(true);
  });
});
