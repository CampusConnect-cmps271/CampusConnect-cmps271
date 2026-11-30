import { CalendarHeart, CircleDashed, Eye, GraduationCap, StickyNote, TriangleAlert, type LucideIcon } from "lucide-react";
import type { CalendarEntry, CalendarEntryKind } from "../calendar";

/**
 * Planner styles shared by server and client components, so not in a "use
 * client" file. Colours are the named tokens in app/globals.css; every kind
 * and status also has an icon and words, so nothing relies on colour alone.
 */

export const PANEL = "flex flex-col gap-3 rounded-xl border border-[var(--border)] bg-white p-4 shadow-[var(--shadow-sm)]";
export const PANEL_HEADING = "text-base font-semibold text-[var(--ink)]";

export const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)]";

/** The team's Sprint 5 minimum: 44px targets. */
export const TARGET = "min-h-11";
export const ICON_TARGET = "inline-flex h-11 w-11 items-center justify-center";

/** A small secondary link or button that still meets the 44px minimum. */
export const SMALL_ACTION = `inline-flex ${TARGET} items-center gap-1.5 rounded-md border border-[var(--border)] bg-white px-3 text-sm font-medium text-[var(--ink)] hover:border-[var(--maroon)] hover:text-[var(--maroon)] ${FOCUS}`;
export const PRIMARY_ACTION = `inline-flex ${TARGET} items-center gap-1.5 rounded-md bg-[var(--maroon)] px-3 text-sm font-semibold text-white hover:bg-[var(--maroon-dark)] ${FOCUS}`;

export const KIND_NAME: Record<CalendarEntryKind, string> = {
  class: "Class",
  item: "Your item",
  event: "Event",
};

export const KIND_ICON: Record<CalendarEntryKind, LucideIcon> = {
  class: GraduationCap,
  item: StickyNote,
  event: CalendarHeart,
};

export const TENTATIVE_ICON = CircleDashed;
export const CONFLICT_ICON = TriangleAlert;
export const PREVIEW_ICON = Eye;

export const KIND_STYLE: Record<CalendarEntryKind, string> = {
  class: "border-[var(--maroon)] bg-[var(--maroon-100)] text-[var(--maroon-deep)]",
  item: "border-[var(--plan-item)] bg-[var(--plan-item-50)] text-[var(--plan-item-ink)]",
  event: "border-[var(--plan-event)] bg-[var(--plan-event-50)] text-[var(--plan-event-ink)]",
};

/** Typed class times: a dashed outline on a white fill. */
export const TENTATIVE_STYLE = "border border-dashed border-[var(--maroon)] bg-white text-[var(--maroon-deep)]";

export const CONFLICT_CLASS = "border border-[var(--danger)] text-[var(--danger)]";

/** A section being chosen in the picker: a thick dashed outline on a deeper fill than a saved class. */
export const PREVIEW_STYLE = "border-2 border-dashed border-[var(--maroon)] bg-[var(--maroon-200)] text-[var(--maroon-deep)] shadow-md";

export const CONFLICT_STYLE = {
  backgroundImage: "repeating-linear-gradient(45deg, var(--danger-50) 0 5px, var(--danger-100) 5px 10px)",
};

/** An entry's look: a preview (dashed, striped when it overlaps), then overlap, then tentative, then its kind. */
export function entryStyle(entry: Pick<CalendarEntry, "kind" | "conflict" | "tentative" | "preview">): string {
  if (entry.preview) return entry.conflict ? `${CONFLICT_CLASS} border-2 border-dashed shadow-md` : PREVIEW_STYLE;
  if (entry.conflict) return CONFLICT_CLASS;
  if (entry.tentative) return TENTATIVE_STYLE;
  return KIND_STYLE[entry.kind];
}

/** The words a screen reader hears for an entry's kind. */
export function entryKindText(entry: Pick<CalendarEntry, "kind" | "tentative" | "preview">): string {
  if (entry.preview) return "class, preview, not saved";
  return entry.tentative ? "class, tentative, entered by you" : KIND_NAME[entry.kind].toLowerCase();
}
