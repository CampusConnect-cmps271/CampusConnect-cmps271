import { CalendarDays, ListChecks } from "lucide-react";
import Link from "next/link";
import { FOCUS, TARGET } from "./styles";

const TAB = `inline-flex ${TARGET} items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors duration-200 ${FOCUS}`;

/**
 * The two windows (SCRUM-303 follow-up): the student's real calendar, and
 * the planner where semesters are tried out without touching it.
 */
export function PlannerTabs({ current }: { current: "calendar" | "planner" }) {
  const tab = (active: boolean) => `${TAB} ${active ? "bg-[var(--maroon)] text-white" : "text-[var(--ink)] hover:text-[var(--maroon)]"}`;
  return (
    <nav aria-label="Calendar and planner" className="flex w-fit gap-1 rounded-full border border-[var(--border)] bg-white p-1 shadow-[var(--shadow-sm)]">
      <Link href="/calendar" aria-current={current === "calendar" ? "page" : undefined} className={tab(current === "calendar")}>
        <CalendarDays aria-hidden="true" className="h-4 w-4" />
        Calendar
      </Link>
      <Link href="/planner" aria-current={current === "planner" ? "page" : undefined} className={tab(current === "planner")}>
        <ListChecks aria-hidden="true" className="h-4 w-4" />
        Planner
      </Link>
    </nav>
  );
}
