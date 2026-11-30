import { allDayItemEntries, occurrenceEntries } from "./calendar-data";
import { calendarSlots, type CalendarSlot, type ConflictReport, type ConflictSide, type ScheduleConflict } from "./conflicts";
import { formatTermDate } from "./terms";
import { timeFromMinutes } from "./time";
import type { PlanDetails, PlanItem, PlannedCourse, PlannerEvent } from "./types";

/**
 * The plan page's week calendar: which week to show, and what is on it.
 * Pure date arithmetic on YYYY-MM-DD strings, read as UTC calendar days;
 * the times come from calendarSlots, already in Beirut.
 */

const DAY = 86_400_000;

/** Own items may fall this many days either side of the plan's classes, as planner_check_item allows. */
export const ITEM_WINDOW_DAYS = 30;

const parse = (date: string) => Date.parse(`${date}T00:00:00Z`);
const format = (time: number) => new Date(time).toISOString().slice(0, 10);

export function addDays(date: string, days: number): string {
  return format(parse(date) + days * DAY);
}

/** The Monday on or before a date. */
export function mondayOf(date: string): string {
  return addDays(date, -((new Date(parse(date)).getUTCDay() + 6) % 7));
}

/** A real calendar date as YYYY-MM-DD, else null. */
export function parseCalendarDate(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const time = parse(value);
  return Number.isNaN(time) || format(time) !== value ? null : value;
}

/** The dates the plan's own items may use. */
export function itemWindow(plan: Pick<PlanDetails, "starts_on" | "ends_on">): { first: string; last: string } {
  return { first: addDays(plan.starts_on, -ITEM_WINDOW_DAYS), last: addDays(plan.ends_on, ITEM_WINDOW_DAYS) };
}

/** The Mondays the calendar can show: the classes' weeks, stretched to reach anything on it. */
export function calendarRange(
  plan: Pick<PlanDetails, "starts_on" | "ends_on">,
  dates: readonly string[],
): { first: string; last: string } {
  const sorted = [plan.starts_on, plan.ends_on, ...dates].sort();
  return { first: mondayOf(sorted[0]), last: mondayOf(sorted[sorted.length - 1]) };
}

/**
 * The Monday to show: the requested week if it is in range, else this week
 * while the range includes it, else the first week of classes.
 */
export function pickWeek(
  requested: unknown,
  today: string,
  plan: Pick<PlanDetails, "starts_on">,
  range: { first: string; last: string },
): string {
  const asked = parseCalendarDate(Array.isArray(requested) ? requested[0] : requested);
  const inRange = (monday: string) => monday >= range.first && monday <= range.last;
  if (asked && inRange(mondayOf(asked))) return mondayOf(asked);
  if (inRange(mondayOf(today))) return mondayOf(today);
  return mondayOf(plan.starts_on);
}

/** The week's seven dates, Monday first. */
export function weekDates(monday: string): string[] {
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index));
}

/** "Week 6 of classes", or where the week falls outside them. */
export function classWeekLabel(monday: string, plan: Pick<PlanDetails, "starts_on" | "ends_on">): string {
  const sunday = addDays(monday, 6);
  if (sunday < plan.starts_on) return "Before classes start";
  if (monday > plan.ends_on) return "After classes end";
  const weeks = Math.round((parse(monday) - parse(mondayOf(plan.starts_on))) / (7 * DAY)) + 1;
  return `Week ${weeks} of classes`;
}

const MONTH = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "short" });

/** "15–21 Feb 2027", "29 Mar – 4 Apr 2027" or "28 Dec 2026 – 3 Jan 2027". */
export function formatWeekRange(monday: string): string {
  const sunday = addDays(monday, 6);
  const [startYear, , startDay] = monday.split("-").map(Number);
  const [endYear, , endDay] = sunday.split("-").map(Number);
  const startMonth = MONTH.format(parse(monday));
  const endMonth = MONTH.format(parse(sunday));
  if (startYear !== endYear) return `${startDay} ${startMonth} ${startYear} – ${endDay} ${endMonth} ${endYear}`;
  if (startMonth !== endMonth) return `${startDay} ${startMonth} – ${endDay} ${endMonth} ${endYear}`;
  return `${startDay}–${endDay} ${endMonth} ${endYear}`;
}

/** What a week entry is: a class, one of the student's items, or an event they're going to. */
export type CalendarEntryKind = "class" | "item" | "event";

/** One thing on one day of the week view. */
export type CalendarEntry = {
  key: string;
  kind: CalendarEntryKind;
  label: string;
  /** The course an item belongs to, if any. */
  detail?: string;
  /** Where it is on the page (or the event's page). */
  href: string;
  date: string;
  /** Minutes after Beirut midnight; null for an all-day item. */
  start_minute: number | null;
  end_minute: number | null;
  /** Overlaps something else on this date. */
  conflict: boolean;
  /** A class time the student typed (before sections replaced typing): tentative, not AUB's. */
  tentative?: boolean;
  /** A time of the section being chosen in the section picker, not saved yet. */
  preview?: boolean;
  /**
   * What a class belongs to, so a section picker's preview can replace it:
   * "section:<crn>" for a chosen section's times, "course:<plan course>" for
   * typed ones.
   */
  group?: string;
  /** The item's id, so the calendar can open it for editing. */
  item_id?: string;
};

/** One side of a conflict as a stable string: "meeting:<id>", "item:<id>" or "event:<id>". */
export const conflictSideKey = (side: ConflictSide) =>
  side.kind === "meeting" ? `meeting:${side.meeting_id}` : side.kind === "item" ? `item:${side.item_id}` : `event:${side.event_id}`;

/** A conflict as a stable string, the same before and after a re-render, so a fix can be confirmed. */
export const conflictKey = (conflict: Pick<ScheduleConflict, "sides" | "weekday" | "start_minute" | "end_minute">) =>
  [...conflict.sides.map(conflictSideKey)]
    .sort()
    .concat(`${conflict.weekday}`, `${conflict.start_minute}-${conflict.end_minute}`)
    .join("|");

const sideKey = conflictSideKey;

/**
 * What the week shows, day by day (Monday first), timed entries in start
 * order after all-day ones. Entries come from the unified calendar data's
 * conversion (calendar-data.ts), so the week and getCalendarData name and
 * place things alike.
 */
export function weekEntries({
  plan,
  events,
  slots,
  report,
  monday,
}: {
  plan: PlanDetails;
  events: readonly PlannerEvent[];
  slots: readonly CalendarSlot[];
  report: ConflictReport;
  monday: string;
}): CalendarEntry[][] {
  const dates = weekDates(monday);
  // Typed class times are tentative; section times come from AUB's schedule.
  const typedMeetings = new Set(
    plan.courses.flatMap((planned) => planned.meetings.filter((meeting) => meeting.source !== "resis").map((meeting) => meeting.id)),
  );
  // Each class time's section (or course, when typed), so a section preview can replace it.
  const groups = new Map(
    plan.courses.flatMap((planned) =>
      planned.meetings.map((meeting) => [meeting.id, meeting.crn ? `section:${meeting.crn}` : `course:${planned.plan_course_id}`] as const),
    ),
  );

  const conflictDates = new Map<string, Set<string>>();
  for (const conflict of report.conflicts) {
    for (const side of conflict.sides) {
      const key = sideKey(side);
      const known = conflictDates.get(key) ?? new Set<string>();
      for (const date of conflict.dates) known.add(date);
      conflictDates.set(key, known);
    }
  }

  const days: CalendarEntry[][] = dates.map(() => []);

  for (const entry of allDayItemEntries(plan)) {
    const index = dates.indexOf(entry.all_day_date ?? "");
    if (index === -1) continue;
    days[index].push({
      key: entry.id,
      kind: "item",
      label: entry.title,
      detail: entry.course_code,
      href: `#${entry.anchor}`,
      date: entry.all_day_date ?? "",
      start_minute: null,
      end_minute: null,
      conflict: false,
      item_id: entry.id.slice("item:".length),
    });
  }

  // One entry per slot: the week draws each day's stretch on its own.
  const occurrences = slots
    .filter((slot) => dates.includes(slot.date))
    .map((slot) => ({ side: slot.side, starts_at: "", ends_at: "", slots: [slot] }));
  for (const entry of occurrenceEntries(occurrences, { plan, events })) {
    const [slot] = entry.slices;
    const key = sideKey(entry.side!);
    days[dates.indexOf(slot.date)].push({
      key: `${key}:${slot.date}:${slot.start_minute}`,
      kind: entry.kind === "class" ? "class" : entry.kind === "item" ? "item" : "event",
      label: entry.cancelled ? `${entry.title} (cancelled)` : entry.title,
      detail: entry.kind === "item" ? entry.course_code : undefined,
      href: `#${entry.anchor}`,
      date: slot.date,
      start_minute: slot.start_minute,
      end_minute: slot.end_minute,
      conflict: conflictDates.get(key)?.has(slot.date) ?? false,
      tentative: entry.side?.kind === "meeting" ? typedMeetings.has(entry.side.meeting_id) : undefined,
      group: entry.side?.kind === "meeting" ? groups.get(entry.side.meeting_id) : undefined,
      item_id: entry.side?.kind === "item" ? entry.side.item_id : undefined,
    });
  }

  return days.map((entries) =>
    entries.sort(
      (a, b) =>
        (a.start_minute ?? -1) - (b.start_minute ?? -1) || (a.end_minute ?? -1) - (b.end_minute ?? -1) || a.label.localeCompare(b.label),
    ),
  );
}

const BEIRUT_DATE = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Beirut",
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});
const BEIRUT_TIME = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Beirut", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** "Wed, 17 Feb 2027 · 13:00–15:00" in Beirut, or both ends in full when it spans days. */
export function formatEventWhen(event: { starts_at: string; ends_at: string }): string {
  const start = new Date(event.starts_at);
  const end = new Date(event.ends_at);
  const startDate = BEIRUT_DATE.format(start);
  const endDate = BEIRUT_DATE.format(end);
  if (startDate === endDate) return `${startDate} · ${BEIRUT_TIME.format(start)}–${BEIRUT_TIME.format(end)}`;
  return `${startDate} ${BEIRUT_TIME.format(start)} – ${endDate} ${BEIRUT_TIME.format(end)}`;
}

/** "Tue, 2 Mar 2027 · 10:00–11:00", or "· all day". */
export function formatItemWhen(item: { on_date: string; start_minute: number | null; end_minute: number | null }): string {
  const times =
    item.start_minute === null || item.end_minute === null
      ? "all day"
      : `${timeFromMinutes(item.start_minute)}–${timeFromMinutes(item.end_minute)}`;
  return `${formatTermDate(item.on_date)} · ${times}`;
}

/**
 * Everything the plan page's calendar needs: the week to show (the
 * requested ?week= if it is in range) and what is on it.
 */
export function planCalendar({
  plan,
  events,
  report,
  week,
  today,
  label = (monday) => classWeekLabel(monday, plan),
}: {
  plan: PlanDetails;
  events: readonly PlannerEvent[];
  report: ConflictReport;
  week: unknown;
  today: string;
  /** What each week is called beside its dates; a plan says which week of classes it is. */
  label?: (monday: string) => string;
}): { monday: string; range: { first: string; last: string }; today: string; days: CalendarEntry[][]; weeks: CalendarWeekData[] } {
  const going = events.filter((event) => event.going);
  const slots = calendarSlots({ ...plan, events: going });
  const range = calendarRange(plan, [...plan.items.map((item) => item.on_date), ...slots.map((slot) => slot.date)]);
  const monday = pickWeek(week, today, plan, range);
  // Every week the calendar can show, so moving between weeks needs no round trip.
  const weeks: CalendarWeekData[] = [];
  for (let current = range.first; current <= range.last; current = addDays(current, 7)) {
    weeks.push({
      monday: current,
      title: formatWeekRange(current),
      classWeek: label(current),
      days: weekEntries({ plan, events: going, slots, report, monday: current }),
    });
  }
  return { monday, range, today, days: weeks.find((data) => data.monday === monday)?.days ?? [], weeks };
}

/** One week of the calendar, ready to draw: its Monday, title, place in the term and entries. */
export type CalendarWeekData = {
  monday: string;
  /** "15–21 Feb 2027". */
  title: string;
  /** "Week 6 of classes", "Before classes start". */
  classWeek: string;
  /** Seven days, Monday first. */
  days: CalendarEntry[][];
};

/** The calendar's views: the week (the default) or the Beirut day. */
export type CalendarView = "week" | "today";

/** ?view=today, else the week. */
export function parseCalendarView(value: unknown): CalendarView {
  return (Array.isArray(value) ? value[0] : value) === "today" ? "today" : "week";
}

/**
 * Today's entries, from the same week data as the week view, so names and
 * conflict marks are the same in both.
 */
export function planToday({
  plan,
  events,
  report,
  today,
}: {
  plan: PlanDetails;
  events: readonly PlannerEvent[];
  report: ConflictReport;
  today: string;
}): CalendarEntry[] {
  const going = events.filter((event) => event.going);
  const slots = calendarSlots({ ...plan, events: going });
  const monday = mondayOf(today);
  return weekEntries({ plan, events: going, slots, report, monday })[weekDates(monday).indexOf(today)] ?? [];
}

/**
 * The planner's week (SCRUM-303 follow-up): one typical week of the term,
 * Monday to Sunday, so every class shows on its weekday even when classes
 * start mid-week. It is the first full week of classes; a term too short
 * for one uses its first week. Classes only: the student's items and events
 * live on their calendar.
 */
export function typicalWeekMonday(plan: Pick<PlanDetails, "starts_on" | "ends_on">): string {
  const first = mondayOf(plan.starts_on);
  if (first === plan.starts_on) return first;
  const next = addDays(first, 7);
  return addDays(next, 6) <= plan.ends_on ? next : first;
}

/** The planner's typical week, ready to draw. `report` is the plan's course-only conflict check. */
export function typicalWeek(plan: PlanDetails, report: ConflictReport): CalendarWeekData {
  const monday = typicalWeekMonday(plan);
  const week: PlanDetails = { ...plan, starts_on: monday, ends_on: addDays(monday, 6), items: [] };
  const slots = calendarSlots({ ...week, events: [] });
  return { monday, title: "A typical week", classWeek: "", days: weekEntries({ plan: week, events: [], slots, report, monday }) };
}

/** A semester the student committed to their calendar: its official dates and copied class times. */
export type CalendarTerm = {
  term: string;
  starts_on: string;
  ends_on: string;
  /** The plan it came from, while that plan exists. */
  plan_id: string | null;
  courses: PlannedCourse[];
};

/** How far the calendar reaches around today, even with nothing on it. */
export const CALENDAR_REACH = { weeksBack: 4, weeksAhead: 12 } as const;

/**
 * The student's real calendar as one "plan" the week and conflict code can
 * read: every committed term's classes, each kept to its own dates (so a
 * term that starts on a Wednesday has no classes before it), and the
 * student's own items. Spans today's weeks and everything on it.
 */
export function calendarPlan({
  studentId,
  terms,
  items,
  today,
}: {
  studentId: string;
  terms: readonly CalendarTerm[];
  items: readonly PlanItem[];
  today: string;
}): PlanDetails {
  const courses = terms.flatMap((term) => term.courses.map((course) => ({ ...course, starts_on: term.starts_on, ends_on: term.ends_on })));
  const dates = [
    addDays(mondayOf(today), -7 * CALENDAR_REACH.weeksBack),
    addDays(mondayOf(today), 7 * CALENDAR_REACH.weeksAhead + 6),
    ...terms.flatMap((term) => [term.starts_on, term.ends_on]),
    ...items.map((item) => item.on_date),
  ].sort();
  return {
    id: "calendar",
    student_id: studentId,
    term: "Calendar",
    starts_on: dates[0],
    ends_on: dates[dates.length - 1],
    course_ids: [],
    courses,
    items: [...items],
    semester: null,
  };
}

/** "Week 6 of classes · Spring 2027" while a committed term has classes that week, else nothing. */
export function calendarWeekLabel(monday: string, terms: readonly Pick<CalendarTerm, "term" | "starts_on" | "ends_on">[]): string {
  const sunday = addDays(monday, 6);
  const term = terms.find((candidate) => candidate.starts_on <= sunday && monday <= candidate.ends_on);
  return term ? `${classWeekLabel(monday, term)} · ${term.term}` : "";
}

/** The dates the calendar's own items may use, as calendar_items allows. */
export const CALENDAR_ITEM_DATES = { first: "2025-01-01", last: "2036-12-31" } as const;

/**
 * On the calendar a class opens the plan it was committed from (its course
 * card), not a row on the page; the planner if that plan is gone.
 */
export function linkClassesToPlans(entries: readonly CalendarEntry[], terms: readonly CalendarTerm[]): CalendarEntry[] {
  const plans = new Map<string, string | null>(
    terms.flatMap((term) => term.courses.flatMap((course) => course.meetings.map((meeting): [string, string | null] => [`#meeting-${meeting.id}`, term.plan_id]))),
  );
  return entries.map((entry) => {
    if (entry.kind !== "class" || !plans.has(entry.href)) return entry;
    const planId = plans.get(entry.href);
    return { ...entry, href: planId ? `/planner/${planId}` : "/planner" };
  });
}
