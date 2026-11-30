/**
 * Campus dates and times for messages and notifications (SCRUM-304). Always
 * Asia/Beirut, whatever zone the server or the browser runs in, so the server
 * and every browser render the same text. Pure; `now` is passed in.
 */

export const CAMPUS_TIME_ZONE = "Asia/Beirut";

const DAY_KEY = new Intl.DateTimeFormat("en-CA", { timeZone: CAMPUS_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });
const CLOCK = new Intl.DateTimeFormat("en-GB", { timeZone: CAMPUS_TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const SHORT_DATE = new Intl.DateTimeFormat("en-GB", { timeZone: CAMPUS_TIME_ZONE, day: "numeric", month: "short" });
const LONG_DATE = new Intl.DateTimeFormat("en-GB", { timeZone: CAMPUS_TIME_ZONE, day: "numeric", month: "short", year: "numeric" });
const WEEKDAY_DATE = new Intl.DateTimeFormat("en-GB", { timeZone: CAMPUS_TIME_ZONE, weekday: "short", day: "numeric", month: "short" });
const DATE_TIME = new Intl.DateTimeFormat("en-GB", { timeZone: CAMPUS_TIME_ZONE, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

const toDate = (at: Date | string) => (typeof at === "string" ? new Date(at) : at);

/** The Beirut calendar date, as yyyy-mm-dd. */
export function campusDay(at: Date | string): string {
  return DAY_KEY.format(toDate(at));
}

/** Whole Beirut calendar days from `at` to `now`: 0 today, 1 yesterday. Never negative (clock skew). */
export function campusDaysAgo(at: Date | string, now: Date): number {
  const days = Math.round((Date.parse(campusDay(now)) - Date.parse(campusDay(at))) / 86_400_000);
  return Math.max(0, days);
}

/** "14:05", Beirut wall clock, 24-hour. */
export function formatClock(at: Date | string): string {
  return CLOCK.format(toDate(at));
}

/** "3 Nov", or "3 Nov 2025" when it isn't this year. */
function formatDate(at: Date | string, now: Date): string {
  return campusDay(at).slice(0, 4) === campusDay(now).slice(0, 4) ? SHORT_DATE.format(toDate(at)) : LONG_DATE.format(toDate(at));
}

/** "3 Nov 2026", the Beirut date. */
export function formatCampusDate(at: Date | string): string {
  return LONG_DATE.format(toDate(at));
}

/** "3 Nov 2026, 14:05", Beirut time: for records where the full date matters (admin pages). */
export function formatCampusDateTime(at: Date | string): string {
  return DATE_TIME.format(toDate(at));
}

/** For a list row: "14:05" today, "Yesterday", then "3 Nov" (or "3 Nov 2025"). */
export function formatListTime(at: Date | string, now: Date): string {
  const days = campusDaysAgo(at, now);
  if (days === 0) return formatClock(at);
  if (days === 1) return "Yesterday";
  return formatDate(at, now);
}

/** When something happened, with its time: "14:05", "Yesterday, 14:05", "3 Nov, 14:05". */
export function formatWhen(at: Date | string, now: Date): string {
  const days = campusDaysAgo(at, now);
  if (days === 0) return formatClock(at);
  return `${days === 1 ? "Yesterday" : formatDate(at, now)}, ${formatClock(at)}`;
}

/** A day separator: "Today", "Yesterday", "Mon 3 Nov" this year, else "3 Nov 2025". */
export function formatDayLabel(at: Date | string, now: Date): string {
  const days = campusDaysAgo(at, now);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return campusDay(at).slice(0, 4) === campusDay(now).slice(0, 4) ? WEEKDAY_DATE.format(toDate(at)) : LONG_DATE.format(toDate(at));
}
