"use client";

import type { CSSProperties, ReactNode } from "react";
import type { CalendarEntry } from "../calendar";
import { formatTermDate } from "../terms";
import { timeFromMinutes } from "../time";
import { usePlanPage } from "./PlanPageContext";
import motion from "./planner.module.css";
import { CONFLICT_ICON, entryKindText, KIND_ICON, TENTATIVE_ICON } from "./styles";

/** Smooth changes of state: hover lift, highlight and dimming. */
const MOTION = "transition-[opacity,box-shadow,transform,filter] duration-200 ease-out motion-safe:hover:-translate-y-px";

/** "11:00–12:15", or "All day". */
export function entryTimes(entry: Pick<CalendarEntry, "start_minute" | "end_minute">): string {
  return entry.start_minute === null || entry.end_minute === null
    ? "All day"
    : `${timeFromMinutes(entry.start_minute)}–${timeFromMinutes(entry.end_minute)}`;
}

/**
 * An entry's accessible name: the text it shows first (so voice users can say
 * what they see), then its date, kind and any overlap. "MATH 202 11:00–12:15,
 * Tue, 16 Feb 2027, class, overlaps something else".
 */
export function entryAccessibleName(entry: CalendarEntry, visible: string): string {
  // A short block or an all-day row shows only its title; its times still belong in the name.
  const times = visible.includes(entryTimes(entry)) ? "" : entryTimes(entry);
  return [visible, formatTermDate(entry.date), times, entryKindText(entry), entry.conflict ? "overlaps something else" : ""]
    .filter(Boolean)
    .join(", ");
}

/** "MATH 202, CRN 90012" for a section's group, else the course code. */
export function sectionLabel(code: string, group: string): string {
  return group.startsWith("section:") ? `${code}, CRN ${group.slice("section:".length)}` : code;
}

/** The entry's times in <time> elements, Beirut wall-clock times on its date. */
export function EntryTime({ entry, className }: { entry: CalendarEntry; className?: string }) {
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
      <time dateTime={`${entry.date}T${start}`}>{start}</time>–<time dateTime={`${entry.date}T${end}`}>{timeFromMinutes(entry.end_minute)}</time>
    </span>
  );
}

/** The kind's icon, plus the tentative and overlap icons, never colour alone. Hidden from screen readers: the name says it. */
export function EntryIcons({ entry, className = "h-3.5 w-3.5 shrink-0" }: { entry: CalendarEntry; className?: string }) {
  const Kind = KIND_ICON[entry.kind];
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
}: {
  entry: CalendarEntry;
  visible: string;
  className: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const page = usePlanPage();
  const name = entryAccessibleName(entry, visible);
  // A highlighted section's times light up; everything else steps back.
  const highlight = page?.highlight ?? null;
  const lit = Boolean(highlight && entry.group && highlight.groups.includes(entry.group));
  const look = `${className} ${MOTION} ${
    lit ? `z-30 ring-2 ring-[var(--maroon)] ring-offset-1 shadow-md ${motion.glow}` : highlight ? motion.dimmed : ""
  }`;
  const state = { "data-highlighted": lit ? "true" : undefined };
  if (entry.kind === "item" && entry.item_id) {
    const itemId = entry.item_id;
    return (
      <button type="button" onClick={() => page?.openEdit(itemId)} aria-label={`Edit ${name}`} title={name} className={look} style={style} {...state}>
        {children}
      </button>
    );
  }
  const group = entry.group;
  return (
    <a
      href={entry.href}
      aria-label={name}
      title={name}
      className={look}
      style={style}
      {...state}
      // A class also lights up its section (or typed course) on the calendar.
      onClick={group ? () => page?.toggleHighlight({ key: group, label: sectionLabel(entry.label, group), groups: [group] }) : undefined}
    >
      {children}
    </a>
  );
}
