import { AppShell } from "@/components/AppShell";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/modules/auth";
import { withSentrySpan } from "@/modules/sentry";
import {
  checkPlanConflicts,
  commitStatus,
  getCommittedClasses,
  getPlanSectionState,
  getSectionPicker,
  parsePlannerSearch,
  PlanView,
  searchCoursesForPlan,
  SECTION_NOTICES,
  typicalWeek,
} from "@/modules/planner";
import { readPlan } from "./read-plan";

export const metadata: Metadata = {
  title: "Semester plan · CampusConnect",
};

type PlanPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    q?: string | string[];
    sections?: string | string[];
    done?: string | string[];
    what?: string | string[];
  }>;
};

const single = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? null;

export default async function PlanPage({ params, searchParams }: PlanPageProps) {
  await requireUser();
  const { id } = await params;

  // Unknown ids and other students' plans (hidden by RLS) are both 404s;
  // layout.tsx has already checked, and this is the same cached read.
  const plan = await readPlan(id);
  if (!plan) notFound();

  const search = await searchParams;
  const pickerFor = single(search.sections);
  const donePlanCourse = single(search.done);
  const what = SECTION_NOTICES.find((notice) => notice === single(search.what));
  const [results, sectionState, picker, committed] = await withSentrySpan("planner.plan_page", "function", () =>
    Promise.all([
      searchCoursesForPlan(parsePlannerSearch(search.q), plan.semester?.id),
      getPlanSectionState(plan),
      pickerFor ? getSectionPicker(plan, pickerFor) : Promise.resolve(null),
      getCommittedClasses(plan.term),
    ]),
  );

  // Checked on every render, so after every action, against the saved plan.
  // Planning is about the plan's classes: items and events live on the calendar.
  const report = checkPlanConflicts(plan);

  return (
    <AppShell>
      <main id="main-content" className="flex-1 bg-[var(--maroon-50)] px-4 py-5 sm:px-6 sm:py-6">
        <PlanView
          plan={plan}
          report={report}
          query={parsePlannerSearch(search.q)}
          results={results}
          week={typicalWeek(plan, report)}
          commit={committed === null ? null : commitStatus(plan, committed)}
          sectionState={sectionState}
          picker={picker}
          done={donePlanCourse && what ? { planCourseId: donePlanCourse, what } : null}
        />
      </main>
    </AppShell>
  );
}
