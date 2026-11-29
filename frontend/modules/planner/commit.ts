import type { CalendarTerm } from "./calendar";
import type { Meeting, PlanDetails, PlannedCourse, Weekday } from "./types";

/**
 * Committing a semester plan to the calendar (SCRUM-303 follow-up): the rows
 * a plan copies, what the calendar's copy looks like as courses again, and
 * whether the copy still matches the plan. Pure, so the planner, the
 * calendar and the tests agree.
 */

/** One weekly class time as calendar_classes stores it. */
export type CommittedClass = {
  course_code: string;
  course_name: string;
  section: string | null;
  crn: string | null;
  weekday: Weekday;
  start_minute: number;
  end_minute: number;
  timezone: string;
  source: "manual" | "resis";
};

/** A calendar_classes row as the calendar reads it. */
export type CommittedClassRow = CommittedClass & {
  id: string;
  term: string;
  starts_on: string;
  ends_on: string;
  plan_id: string | null;
};

/** The plan's class times, as committing copies them. Courses without times have nothing to copy. */
export function classesToCommit(plan: Pick<PlanDetails, "courses">): CommittedClass[] {
  return plan.courses.flatMap((planned) =>
    planned.meetings.map((meeting) => ({
      course_code: planned.code,
      course_name: planned.name,
      section: planned.sections?.find((section) => section.crn === meeting.crn)?.section ?? null,
      crn: meeting.crn ?? null,
      weekday: meeting.weekday,
      start_minute: meeting.start_minute,
      end_minute: meeting.end_minute,
      timezone: meeting.timezone,
      source: meeting.source,
    })),
  );
}

const classKey = (row: Pick<CommittedClass, "course_code" | "crn" | "weekday" | "start_minute" | "end_minute" | "timezone">) =>
  [row.course_code, row.crn ?? "", row.weekday, row.start_minute, row.end_minute, row.timezone].join("|");

/**
 * Where the plan stands with the calendar: not in it, in it as it is now, or
 * in it as it was (the plan changed since it was committed).
 */
export type CommitStatus = "none" | "current" | "changed";

export function commitStatus(plan: Pick<PlanDetails, "courses">, committed: readonly CommittedClass[] | null): CommitStatus {
  if (!committed || committed.length === 0) return "none";
  const now = classesToCommit(plan).map(classKey).sort();
  const then = committed.map(classKey).sort();
  return now.length === then.length && now.every((key, index) => key === then[index]) ? "current" : "changed";
}

/** The calendar's committed rows as terms of courses the week and conflict code can read. */
export function committedTerms(rows: readonly CommittedClassRow[]): CalendarTerm[] {
  const terms = new Map<string, CalendarTerm>();
  for (const row of rows) {
    let term = terms.get(row.term);
    if (!term) {
      term = { term: row.term, starts_on: row.starts_on, ends_on: row.ends_on, plan_id: row.plan_id, courses: [] };
      terms.set(row.term, term);
    }
    const courseId = `calendar:${row.term}:${row.course_code}`;
    let course: PlannedCourse | undefined = term.courses.find((candidate) => candidate.plan_course_id === courseId);
    if (!course) {
      course = {
        plan_course_id: courseId,
        course_id: courseId,
        position: term.courses.length + 1,
        code: row.course_code,
        name: row.course_name,
        credits: null,
        meetings: [],
        sections: [],
      };
      term.courses.push(course);
    }
    const meeting: Meeting = {
      id: row.id,
      plan_course_id: courseId,
      weekday: row.weekday,
      start_minute: row.start_minute,
      end_minute: row.end_minute,
      timezone: row.timezone,
      source: row.source,
      crn: row.crn,
    };
    course.meetings.push(meeting);
    if (row.crn && row.section && !course.sections?.some((section) => section.crn === row.crn)) {
      course.sections?.push({ crn: row.crn, section: row.section, semester_id: "" });
    }
  }
  return [...terms.values()].sort((a, b) => a.starts_on.localeCompare(b.starts_on));
}
