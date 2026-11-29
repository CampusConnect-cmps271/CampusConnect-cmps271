import { addDays, type CalendarEntry, type CalendarWeekData } from "./calendar";
import { calendarSlots, DISPLAY_TIMEZONE, type CalendarSlot } from "./conflicts";
import type { SessionMeeting } from "./sections";
import { weekdayLabel } from "./time";

/**
 * The section picker's calendar preview (SCRUM-303): the calendar as it
 * would be with the sections being chosen. The course's current times go
 * (choosing replaces them), the chosen sections' times join, and every
 * overlap is marked again. Pure. Each day's entries are already Beirut
 * stretches of that day, so two overlap exactly when their minutes do, as
 * the conflict check's half-open intervals: 10:45 to 10:45 is no overlap.
 */

export type SectionPreview = {
  planCourseId: string;
  code: string;
  /** Calendar groups the choice replaces: the course's typed times and its chosen sections. */
  replaces: readonly string[];
  /** The sections being chosen, with their weekly meetings in Beirut. */
  sections: readonly { crn: string; meetings: readonly SessionMeeting[] }[];
};

type Term = { starts_on: string; ends_on: string };

/** A preview as a stable string: the same sections give the same key. */
export const previewKey = (preview: SectionPreview | null) =>
  preview ? `${preview.planCourseId}|${preview.sections.map((section) => section.crn).join(",")}` : "";

/** Where the preview's meetings fall in the term, placed as the conflict check places meetings. */
export function previewSlots(term: Term, preview: SectionPreview): CalendarSlot[] {
  return calendarSlots({
    starts_on: term.starts_on,
    ends_on: term.ends_on,
    courses: [
      {
        plan_course_id: preview.planCourseId,
        course_id: preview.planCourseId,
        meetings: preview.sections.flatMap((section) =>
          section.meetings.map((meeting, index) => ({ id: `${section.crn}:${index}`, ...meeting, timezone: DISPLAY_TIMEZONE })),
        ),
      },
    ],
  });
}

type Timed = CalendarEntry & { start_minute: number; end_minute: number };

const timed = (entry: CalendarEntry): entry is Timed => entry.start_minute !== null && entry.end_minute !== null;
const overlaps = (a: Timed, b: Timed) => a.start_minute < b.end_minute && b.start_minute < a.end_minute;
const inOrder = (a: CalendarEntry, b: CalendarEntry) =>
  (a.start_minute ?? -1) - (b.start_minute ?? -1) || (a.end_minute ?? -1) - (b.end_minute ?? -1) || a.label.localeCompare(b.label);

/** One day's entries with the preview: the replaced times gone, the preview's in, overlaps marked again. */
export function previewDay(entries: readonly CalendarEntry[], date: string, slots: readonly CalendarSlot[], preview: SectionPreview): CalendarEntry[] {
  const kept = entries.filter((entry) => !(entry.group && preview.replaces.includes(entry.group)));
  const added = slots
    .filter((slot) => slot.date === date)
    .map((slot): CalendarEntry => {
      const crn = slot.side.kind === "meeting" ? slot.side.meeting_id.split(":")[0] : "";
      return {
        key: `preview:${crn}:${slot.date}:${slot.start_minute}`,
        kind: "class",
        label: preview.code,
        href: `#course-${preview.planCourseId}`,
        date: slot.date,
        start_minute: slot.start_minute,
        end_minute: slot.end_minute,
        conflict: false,
        preview: true,
        group: `section:${crn}`,
      };
    });
  const all = [...kept, ...added];
  return all
    .map((entry) => (timed(entry) ? { ...entry, conflict: all.some((other) => other !== entry && timed(other) && overlaps(entry, other)) } : entry))
    .sort(inOrder);
}

/** Every week with the preview on it. Days the preview doesn't touch stay as they are. */
export function previewWeeks(weeks: readonly CalendarWeekData[], slots: readonly CalendarSlot[], preview: SectionPreview): CalendarWeekData[] {
  const dates = new Set(slots.map((slot) => slot.date));
  const replaced = (entry: CalendarEntry) => Boolean(entry.group && preview.replaces.includes(entry.group));
  return weeks.map((week) => ({
    ...week,
    days: week.days.map((day, index) => {
      const date = addDays(week.monday, index);
      return dates.has(date) || day.some(replaced) ? previewDay(day, date, slots, preview) : day;
    }),
  }));
}

/** Whether a week shows any of the preview. */
export const showsPreview = (week: Pick<CalendarWeekData, "days">) => week.days.some((day) => day.some((entry) => entry.preview));

/** Something the preview overlaps: a class on weekdays ("Tue"), an item or event on dates ("16 Feb"). */
export type PreviewOverlap = { label: string; when: string[] };

const SHORT_DATE = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short" });
const weekdayOf = (date: string) => ((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;

/** What the preview overlaps across the term, in the order it first happens. */
export function previewOverlaps(weeks: readonly CalendarWeekData[]): PreviewOverlap[] {
  const found = new Map<string, { label: string; weekly: boolean; dates: Set<string> }>();
  for (const day of weeks.flatMap((week) => week.days)) {
    for (const entry of day.filter((candidate) => candidate.preview && candidate.conflict)) {
      if (!timed(entry)) continue;
      for (const other of day) {
        if (other === entry || other.preview || !timed(other) || !overlaps(entry, other)) continue;
        const weekly = other.kind === "class";
        const key = `${weekly ? "class" : "once"}|${other.label}`;
        const known = found.get(key) ?? { label: other.label, weekly, dates: new Set<string>() };
        known.dates.add(entry.date);
        found.set(key, known);
      }
    }
  }
  return [...found.values()].map(({ label, weekly, dates }) => {
    const sorted = [...dates].sort();
    const when = weekly
      ? [...new Set(sorted.map(weekdayOf))].sort((a, b) => a - b).map((weekday) => weekdayLabel(weekday))
      : sorted.map((date) => SHORT_DATE.format(new Date(`${date}T00:00:00Z`)));
    return { label, when };
  });
}

/** "Overlaps CMPS 240 · Tue, Thu; Study group · 16 Feb", or null when nothing overlaps. */
export function overlapText(found: readonly PreviewOverlap[]): string | null {
  if (!found.length) return null;
  const when = (dates: readonly string[]) => (dates.length > 3 ? `${dates.slice(0, 3).join(", ")} +${dates.length - 3} more` : dates.join(", "));
  return `Overlaps ${found.map((overlap) => `${overlap.label} · ${when(overlap.when)}`).join("; ")}`;
}
