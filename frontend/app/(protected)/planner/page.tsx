import { AppShell } from "@/components/AppShell";
import { CalendarClock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/modules/auth";
import { availableTerms, beirutToday, listMyPlans, NewPlanForm, PlanList } from "@/modules/planner";

export const metadata: Metadata = {
  title: "Semester planner · CampusConnect",
};

export default async function PlannerPage() {
  await requireUser();
  const plans = await listMyPlans();
  const terms = availableTerms(
    plans.map((plan) => plan.term),
    beirutToday(),
  );

  return (
    <AppShell>
      <main id="main-content" className="flex-1 bg-white px-4 py-6 sm:py-10">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl font-bold text-[var(--ink)]">Semester planner</h1>
            {plans.length > 0 ? (
              // Opens the plan whose term covers today (or the next one) on its Today view.
              <Link
                href="/calendar?view=today"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-[var(--border)] bg-white px-3 text-sm font-medium text-[var(--ink)] hover:border-[var(--maroon)] hover:text-[var(--maroon)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)]"
              >
                <CalendarClock aria-hidden="true" className="h-4 w-4" />
                Today
              </Link>
            ) : null}
          </div>

          <section aria-labelledby="my-plans-heading" className="flex flex-col gap-3">
            <h2 id="my-plans-heading" className="text-lg font-semibold text-[var(--ink)]">
              My plans
            </h2>
            <PlanList plans={plans} />
          </section>

          <section id="new-plan" aria-labelledby="new-plan-heading" className="flex scroll-mt-24 flex-col gap-3 rounded-xl border border-[var(--border)] p-4">
            <h2 id="new-plan-heading" className="text-lg font-semibold text-[var(--ink)]">
              New plan
            </h2>
            <NewPlanForm terms={terms} />
          </section>
        </div>
      </main>
    </AppShell>
  );
}
