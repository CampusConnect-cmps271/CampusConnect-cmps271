import { CalendarDays } from "lucide-react";
import Link from "next/link";
import { formatTermDate } from "../terms";
import type { PlanSummary } from "../types";
import { FOCUS } from "./styles";

/** "My plans": one link per term, or what to do when there are none. */
export function PlanList({ plans }: { plans: readonly PlanSummary[] }) {
  if (plans.length === 0) {
    return (
      <div className="flex flex-col items-start gap-1 rounded-xl border border-dashed border-[var(--border)] px-4 py-5 text-sm text-[var(--ink-soft)]">
        <CalendarDays aria-hidden="true" className="h-5 w-5 text-[var(--maroon)]" />
        <p className="font-semibold text-[var(--ink)]">You have no plans yet.</p>
        <p>
          Start one for a term in{" "}
          <a href="#new-plan" className="font-medium text-[var(--maroon)] underline">
            New plan
          </a>{" "}
          below: choose the term and select Create plan.
        </p>
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {plans.map((plan) => (
        <li key={plan.id}>
          <Link
            href={`/planner/${plan.id}`}
            className={`flex min-h-11 flex-wrap items-baseline justify-between gap-x-4 gap-y-1 rounded-lg border border-[var(--border)] bg-white px-4 py-3 hover:border-[var(--maroon)] ${FOCUS}`}
          >
            <span className="font-semibold text-[var(--ink)]">{plan.term}</span>
            <span className="text-sm text-[var(--ink-soft)]">
              <time dateTime={plan.starts_on}>{formatTermDate(plan.starts_on)}</time> – <time dateTime={plan.ends_on}>{formatTermDate(plan.ends_on)}</time> ·{" "}
              {plan.course_count} {plan.course_count === 1 ? "course" : "courses"}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
