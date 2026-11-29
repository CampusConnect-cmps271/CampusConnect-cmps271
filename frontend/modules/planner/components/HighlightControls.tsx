"use client";

import { Eye } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { usePlanPage, type Highlight } from "./PlanPageContext";
import { FOCUS, TARGET } from "./styles";

/**
 * A chosen section's header on its course card, as a toggle: pressed, its
 * times light up on the calendar and everything else dims.
 */
export function SectionHighlightButton({ highlight, children }: { highlight: Highlight; children: ReactNode }) {
  const page = usePlanPage();
  const pressed = page?.highlight?.key === highlight.key;
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={() => page?.toggleHighlight(highlight)}
      className={`flex ${TARGET} w-full items-center justify-between gap-2 rounded-md text-left font-medium transition-colors duration-200 ${
        pressed ? "text-[var(--maroon-deep)]" : "hover:text-[var(--maroon)]"
      } ${FOCUS}`}
    >
      <span>{children}</span>
      <span
        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold transition-colors duration-200 ${
          pressed ? "bg-[var(--maroon)] text-white" : "bg-white text-[var(--maroon)]"
        }`}
      >
        <Eye aria-hidden="true" className="h-3 w-3" />
        Show on calendar
      </span>
    </button>
  );
}

/** A course's "View on calendar": goes to the calendar and lights up all the course's times. */
export function ViewOnCalendarLink({ href, code, highlight, className }: { href: string; code: string; highlight: Highlight; className: string }) {
  const page = usePlanPage();
  return (
    <Link
      href={href}
      aria-label={`View on calendar: ${code}`}
      onClick={() => {
        if (page?.highlight?.key !== highlight.key) page?.toggleHighlight(highlight);
      }}
      className={className}
    >
      View on calendar
    </Link>
  );
}
