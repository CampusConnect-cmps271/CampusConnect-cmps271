"use client";

import type { CSSProperties, ReactNode } from "react";
import type { CalendarEntry } from "../calendar";
import { formatTermDate } from "../terms";
import { timeFromMinutes, weekdayLabel } from "../time";
import type { Weekday } from "../types";
import { usePlanPage } from "./PlanPageContext";
import motion from "./planner.module.css";
import { CONFLICT_ICON, entryKindText, KIND_ICON, PREVIEW_ICON, TENTATIVE_ICON } from "./styles";

/** Smooth changes of state: hover lift and shadow. */
const MOTION = "transition-[opacity,box-shadow,transform,filter] duration-200 ease-out motion-safe:hover:-translate-y-px";

/** "11:00–12:15", or "All day". */
export function entryTimes(entry: Pick<CalendarEntry, "start_minute" | "end_minute">): string {
  return entry.start_minute === null || entry.end_minute === null
    ? "All day"
    : `${timeFromMinutes(entry.start_minute)}–${timeFromMinutes(entry.end_minute)}`;
}

/** The ISO weekday of a YYYY-MM-DD date. */
const weekdayOf = (date: string) => (((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1) as Weekday;

/**
 * An entry's accessible name: the text it shows first (so voice users can say
 * what they see), then its date, kind and any overlap. "MATH 202 11:00–12:15,
 * Tue, 16 Feb 2027, class, overlaps something else". In the planner's typical
 * week the day is named instead: "MATH 202 11:00–12:15, Tuesday, class".
 */
export function entryAccessibleName(entry: CalendarEntry, visible: string, typical = false): string {
  // A short block or an all-day row shows only its title; its times still belong in the name.
  const times = visible.includes(entryTimes(entry)) ? "" : entryTimes(entry);
  const day = typical ? weekdayLabel(weekdayOf(entry.date), "long") : formatTermDate(entry.date);
  return [visible, day, times, entryKindText(entry), entry.conflict ? "overlaps something else" : ""]
    .filter(Boolean)
    .join(", ");
}

/** The entry's times in <time> elements, Beirut wall-clock times on its date (times of day in a typical week). */
export function EntryTime({ entry, className, typical = false }: { entry: CalendarEntry; className?: string; typical?: boolean }) {
  if (entry.start_minute === null || entry.end_minute === null) {
    return (
      <time dateTime={entry.date} className={className}>
        All day
      </time>
    );
  }
  const start = timeFromMinutes(entry.start_minute);
  // 24:00 isn't a valid time of day; an entry that runs to midnight ends at 23:59.
  const end = timeFromMinutes(Math.min(entry.end_minute, 23 * 60 + 59));
  return (
    <span className={className}>
      <time dateTime={typical ? start : `${entry.date}T${start}`}>{start}</time>–<time dateTime={typical ? end : `${entry.date}T${end}`}>{timeFromMinutes(entry.end_minute)}</time>
    </span>
  );
}

/** The kind's icon, plus the tentative, preview and overlap icons, never colour alone. Hidden from screen readers: the name says it. */
export function EntryIcons({ entry, className = "h-3.5 w-3.5 shrink-0" }: { entry: CalendarEntry; className?: string }) {
  const Kind = entry.preview ? PREVIEW_ICON : KIND_ICON[entry.kind];
  return (
    <span aria-hidden="true" className="inline-flex shrink-0 items-center gap-0.5">
      {entry.conflict ? <CONFLICT_ICON className={className} /> : null}
      {entry.tentative ? <TENTATIVE_ICON className={className} /> : <Kind className={className} />}
    </span>
  );
}

/**
 * One entry as a control: an item opens the plan page's item dialog; a class
 * or event links to its place on the page (or the event's page). `visible` is
 * the text the entry shows, in order, which starts its accessible name.
 */
export function CalendarEntryControl({
  entry,
  visible,
  className,
  style,
  children,
  typical = false,
}: {
  entry: CalendarEntry;
  visible: string;
  className: string;
  style?: CSSProperties;
  children: ReactNode;
  /** In the planner's typical week: named by weekday, not date. */
  typical?: boolean;
}) {
  const page = usePlanPage();
  const name = entryAccessibleName(entry, visible, typical);
  // A preview's times fade in as the student picks a section.
  const look = `${className} ${MOTION} ${entry.preview ? `z-20 ${motion.previewIn}` : ""}`;
  if (entry.kind === "item" && entry.item_id) {
    const itemId = entry.item_id;
    return (
      <button type="button" onClick={() => page?.openEdit(itemId)} aria-label={`Edit ${name}`} title={name} className={look} style={style}>
        {children}
      </button>
    );
  }
  return (
    <a href={entry.href} aria-label={name} title={name} className={look} style={style}>
      {children}
    </a>
  );
}
