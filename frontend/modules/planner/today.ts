import type { CalendarEntry } from "./calendar";
import { timeFromMinutes } from "./time";

/**
 * The plan page's Today view (SCRUM-303): the Beirut day's calendar entries
 * in time order, what is on now, and what comes next. The entries are the
 * week view's own (weekEntries), so names and conflict marks match.
 */

const BEIRUT_PARTS = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Beirut",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Beirut's date (YYYY-MM-DD) and minute of the day at an instant, whatever the server's zone. */
export function beirutNow(at: Date = new Date()): { date: string; minute: number } {
  const parts = Object.fromEntries(BEIRUT_PARTS.formatToParts(at).map((part) => [part.type, part.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minute: Number(parts.hour) * 60 + Number(parts.minute) };
}

export type TodayAgenda = {
  /** All-day entries first, then timed ones by start, end and title. */
  entries: CalendarEntry[];
  /** Timed entries under way at `minute`. */
  now: CalendarEntry[];
  /** The first timed entry that starts after `minute`, while one is still ahead. */
  next: CalendarEntry | null;
  /** Something timed was on today and all of it has ended. */
  over: boolean;
};

const timed = (entry: CalendarEntry): entry is CalendarEntry & { start_minute: number; end_minute: number } =>
  entry.start_minute !== null && entry.end_minute !== null;

const inOrder = (a: CalendarEntry, b: CalendarEntry) =>
  (a.start_minute ?? -1) - (b.start_minute ?? -1) || (a.end_minute ?? -1) - (b.end_minute ?? -1) || a.label.localeCompare(b.label);

/** The day's entries in time order, with what is on now and next, at `minute` past Beirut midnight. */
export function todayAgenda(entries: readonly CalendarEntry[], minute: number): TodayAgenda {
  const sorted = [...entries].sort(inOrder);
  const timedEntries = sorted.filter(timed);
  return {
    entries: sorted,
    now: timedEntries.filter((entry) => entry.start_minute <= minute && minute < entry.end_minute),
    next: timedEntries.find((entry) => entry.start_minute > minute) ?? null,
    over: timedEntries.length > 0 && timedEntries.every((entry) => entry.end_minute <= minute),
  };
}

/** "Next: MATH 202 at 14:00". */
export function nextText(next: Pick<CalendarEntry, "label" | "start_minute">): string {
  return `Next: ${next.label} at ${timeFromMinutes(next.start_minute ?? 0)}`;
}

/** "MATH 202 until 12:15". */
export function nowText(entry: Pick<CalendarEntry, "label" | "end_minute">): string {
  return `${entry.label} until ${timeFromMinutes(entry.end_minute ?? 0)}`;
}
