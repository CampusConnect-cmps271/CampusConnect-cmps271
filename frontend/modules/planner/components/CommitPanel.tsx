import { CalendarCheck, CalendarPlus, RefreshCw } from "lucide-react";
import Link from "next/link";
import { commitPlan, uncommitPlan } from "../actions";
import type { CommitStatus } from "../commit";
import { PlannerButton } from "./PlannerButton";
import { FOCUS, PANEL, TARGET } from "./styles";

/**
 * Where the plan stands with the student's calendar (SCRUM-303 follow-up):
 * planning changes nothing there until they add the plan; after that, the
 * calendar keeps that copy until they update it or take it out.
 */
export function CommitPanel({ planId, term, status }: { planId: string; term: string; status: CommitStatus | null }) {
  const remove = (
    <PlannerButton action={uncommitPlan} fields={{ planId }} variant="secondary">
      Remove from calendar
    </PlannerButton>
  );

  return (
    <section aria-label="Your calendar" className={`${PANEL} gap-2`}>
      {status === "current" ? (
        <>
          <p className="flex items-center gap-2 text-sm font-semibold text-[var(--success)]">
            <CalendarCheck aria-hidden="true" className="h-4 w-4 shrink-0" />
            {term} is in your calendar.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/calendar" className={`inline-flex ${TARGET} items-center text-sm font-semibold text-[var(--maroon)] hover:underline ${FOCUS}`}>
              Open calendar
            </Link>
            {remove}
          </div>
        </>
      ) : status === "changed" ? (
        <>
          <p className="flex items-center gap-2 text-sm text-[var(--ink)]">
            <RefreshCw aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--warning)]" />
            Your calendar has this plan as it was before.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <PlannerButton action={commitPlan} fields={{ planId }} variant="primary">
              Update calendar
            </PlannerButton>
            {remove}
          </div>
        </>
      ) : (
        <>
          <p className="flex items-center gap-2 text-sm text-[var(--ink-soft)]">
            <CalendarPlus aria-hidden="true" className="h-4 w-4 shrink-0" />
            {status === null ? "We couldn't check your calendar." : "Planning only: your calendar changes when you add this plan."}
          </p>
          <PlannerButton action={commitPlan} fields={{ planId }} variant="primary" className="self-start">
            Add to calendar
          </PlannerButton>
        </>
      )}
    </section>
  );
}
