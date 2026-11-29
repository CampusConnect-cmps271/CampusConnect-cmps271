import { describe, expect, it } from "vitest";
import { planCalendar, type CalendarEntry, type CalendarWeekData } from "./calendar";
import { detectConflicts } from "./conflicts";
import { overlapText, previewDay, previewKey, previewOverlaps, previewSlots, previewWeeks, showsPreview, type SectionPreview } from "./preview";
import type { Meeting, PlanDetails, PlannerEvent, Weekday } from "./types";

// Synthetic plan, not AUB's schedule. Spring 2026-27: classes Wed 13 Jan to Tue 27 Apr 2027.
const SPRING = { starts_on: "2027-01-13", ends_on: "2027-04-27" };

const at = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const meeting = (id: string, planCourseId: string, crn: string, weekday: Weekday, start: string, end: string): Meeting => ({
  id,
  plan_course_id: planCourseId,
  weekday,
  start_minute: at(start),
  end_minute: at(end),
  timezone: "Asia/Beirut",
  source: "resis",
  crn,
});

const semesterId = "73000000-0000-4000-8000-000000000001";
const PLAN: PlanDetails = {
  id: "73000000-0000-4000-8000-0000000000a1",
  student_id: "73000000-0000-4000-8000-0000000000b1",
  term: "Spring 2027",
  ...SPRING,
  course_ids: ["course-math", "course-cmps"],
  courses: [
    {
      plan_course_id: "pc-math",
      course_id: "course-math",
      position: 1,
      code: "MATH 202",
      name: "Differential Equations",
      credits: "3",
      // Section 2: Tue and Thu 11:00–12:15.
      meetings: [meeting("m-math-tue", "pc-math", "90012", 2, "11:00", "12:15"), meeting("m-math-thu", "pc-math", "90012", 4, "11:00", "12:15")],
      sections: [{ crn: "90012", section: "2", semester_id: semesterId }],
    },
    {
      plan_course_id: "pc-cmps",
      course_id: "course-cmps",
      position: 2,
      code: "CMPS 240",
      name: "Discrete Structures",
      credits: "3",
      // Tue and Thu 14:00–15:15.
      meetings: [meeting("m-cmps-tue", "pc-cmps", "90021", 2, "14:00", "15:15"), meeting("m-cmps-thu", "pc-cmps", "90021", 4, "14:00", "15:15")],
      sections: [{ crn: "90021", section: "1", semester_id: semesterId }],
    },
  ],
  // Overlaps Section 2 on Tue 16 Feb.
  items: [{ id: "item-study", plan_id: "73000000-0000-4000-8000-0000000000a1", plan_course_id: null, title: "Study group", on_date: "2027-02-16", start_minute: at("11:30"), end_minute: at("12:30") }],
};

function weeksOf(plan: PlanDetails, events: PlannerEvent[] = []): CalendarWeekData[] {
  return planCalendar({ plan, events, report: detectConflicts({ ...plan, events }), week: "2027-02-15", today: "2026-11-29" }).weeks;
}

const MATH = (sections: SectionPreview["sections"]): SectionPreview => ({
  planCourseId: "pc-math",
  code: "MATH 202",
  replaces: ["course:pc-math", "section:90012"],
  sections,
});

/** Section 1: Mon, Wed, Fri 09:00–09:50. */
const SECTION_1 = { crn: "90011", meetings: [1, 3, 5].map((weekday) => ({ weekday: weekday as Weekday, start_minute: at("09:00"), end_minute: at("09:50") })) };
/** Section 3: Tue, Thu 14:30–15:45, across CMPS 240. */
const SECTION_3 = { crn: "90014", meetings: [2, 4].map((weekday) => ({ weekday: weekday as Weekday, start_minute: at("14:30"), end_minute: at("15:45") })) };
/** The recitation: Wed 16:00–16:50. */
const RECITATION = { crn: "90013", meetings: [{ weekday: 3 as Weekday, start_minute: at("16:00"), end_minute: at("16:50") }] };

const week = (weeks: readonly CalendarWeekData[], monday: string) => weeks.find((data) => data.monday === monday)!;
const labelled = (day: readonly CalendarEntry[]) => day.map((entry) => `${entry.label}${entry.preview ? " (preview)" : ""}${entry.conflict ? " overlap" : ""}`);

describe("the section picker's calendar preview", () => {
  const saved = weeksOf(PLAN);

  it("places a section's weekly meetings on every class date of the term, in Beirut", () => {
    const slots = previewSlots(SPRING, MATH([SECTION_1]));
    // Mon/Wed/Fri from Wed 13 Jan to Mon 26 Apr: 45 dates.
    expect(slots).toHaveLength(45);
    expect(slots[0]).toMatchObject({ date: "2027-01-13", start_minute: 540, end_minute: 590 });
    expect(slots.at(-1)).toMatchObject({ date: "2027-04-26", start_minute: 540, end_minute: 590 });
    // Beirut's clocks go forward on Sun 28 Mar; a class the next day is still 09:00 on the calendar.
    expect(slots.find((slot) => slot.date === "2027-03-29")).toMatchObject({ start_minute: 540, end_minute: 590 });
  });

  it("replaces the course's current section with the previewed one, and marks overlaps again", () => {
    const preview = MATH([SECTION_1]);
    const weeks = previewWeeks(saved, previewSlots(SPRING, preview), preview);
    const shown = week(weeks, "2027-02-15");
    // Tuesday: Section 2 and its overlap with the study group are gone.
    expect(labelled(week(saved, "2027-02-15").days[1])).toEqual(["MATH 202 overlap", "Study group overlap", "CMPS 240"]);
    expect(labelled(shown.days[1])).toEqual(["Study group", "CMPS 240"]);
    // Monday: the preview, clear.
    expect(labelled(shown.days[0])).toEqual(["MATH 202 (preview)"]);
    expect(shown.days[0][0]).toMatchObject({ kind: "class", href: "#course-pc-math", start_minute: 540, end_minute: 590, group: "section:90011" });
    expect(showsPreview(shown)).toBe(true);
  });

  it("marks a preview that overlaps a class, and the class, then says what it overlaps", () => {
    const preview = MATH([SECTION_3]);
    const weeks = previewWeeks(saved, previewSlots(SPRING, preview), preview);
    expect(labelled(week(weeks, "2027-02-15").days[1])).toEqual(["Study group", "CMPS 240 overlap", "MATH 202 (preview) overlap"]);
    expect(previewOverlaps(weeks)).toEqual([{ label: "CMPS 240", when: ["Tue", "Thu"] }]);
    expect(overlapText(previewOverlaps(weeks))).toBe("Overlaps CMPS 240 · Tue, Thu");
  });

  it("says an item or event it overlaps by date, and a linked section joins the preview", () => {
    const preview = MATH([{ crn: "90012", meetings: [2, 4].map((weekday) => ({ weekday: weekday as Weekday, start_minute: at("11:00"), end_minute: at("12:15") })) }, RECITATION]);
    const weeks = previewWeeks(saved, previewSlots(SPRING, preview), preview);
    const shown = week(weeks, "2027-02-15");
    expect(labelled(shown.days[1])).toEqual(["MATH 202 (preview) overlap", "Study group overlap", "CMPS 240"]);
    expect(labelled(shown.days[2])).toEqual(["MATH 202 (preview)"]);
    expect(overlapText(previewOverlaps(weeks))).toBe("Overlaps Study group · 16 Feb");
  });

  it("touches at the edges without overlapping, as the conflict check does", () => {
    // Ends at 14:00, exactly when CMPS 240 starts.
    const preview = MATH([{ crn: "90015", meetings: [{ weekday: 2, start_minute: at("12:45"), end_minute: at("14:00") }] }]);
    const weeks = previewWeeks(saved, previewSlots(SPRING, preview), preview);
    expect(previewOverlaps(weeks)).toEqual([]);
    expect(overlapText([])).toBeNull();
  });

  it("shortens a long list of dates", () => {
    expect(overlapText([{ label: "Club fair", when: ["3 Feb", "10 Feb", "17 Feb", "24 Feb", "3 Mar"] }])).toBe("Overlaps Club fair · 3 Feb, 10 Feb, 17 Feb +2 more");
  });

  it("previews on Today's entries too, and only from the first day of classes", () => {
    const preview = MATH([SECTION_1]);
    const slots = previewSlots(SPRING, preview);
    expect(labelled(previewDay([], "2027-03-01", slots, preview))).toEqual(["MATH 202 (preview)"]);
    // Classes start on Wed 13 Jan: Mon 11 Jan stays as it was.
    const first = week(previewWeeks(saved, slots, preview), "2027-01-11");
    expect(first.days[0]).toEqual(week(saved, "2027-01-11").days[0]);
    expect(labelled(first.days[2])).toEqual(["MATH 202 (preview)"]);
    expect(showsPreview(week(saved, "2027-01-11"))).toBe(false);
  });

  it("keys a preview by its course and sections", () => {
    expect(previewKey(null)).toBe("");
    expect(previewKey(MATH([SECTION_1, RECITATION]))).toBe("pc-math|90011,90013");
    expect(previewKey(MATH([{ ...SECTION_1, meetings: [] }, RECITATION]))).toBe("pc-math|90011,90013");
  });
});
