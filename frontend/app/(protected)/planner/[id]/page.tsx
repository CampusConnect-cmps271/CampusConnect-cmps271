import { AppShell } from "@/components/AppShell";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/modules/auth";
import {
  beirutToday,
  checkPlanConflicts,
  getMyPlan,
  getPlanSectionState,
  getSectionPicker,
  listSavedEventsNear,
  parsePlannerSearch,
  planCalendar,
  PlanView,
  searchCoursesForPlan,
  SECTION_NOTICES,
} from "@/modules/planner";

export const metadata: Metadata = {
  title: "Semester plan · CampusConnect",
};

type PlanPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    q?: string | string[];
    week?: string | string[];
    sections?: string | string[];
    done?: string | string[];
    what?: string | string[];
  }>;
};

const single = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? null;

export default async function PlanPage({ params, searchParams }: PlanPageProps) {
  await requireUser();
  const { id } = await params;

  // Unknown ids and other students' plans (hidden by RLS) are both 404s.
  const plan = await getMyPlan(id);
  if (!plan) notFound();

  const search = await searchParams;
  const pickerFor = single(search.sections);
  const donePlanCourse = single(search.done);
  const what = SECTION_NOTICES.find((notice) => notice === single(search.what));
  const [events, results, sectionState, picker] = await Promise.all([
    listSavedEventsNear(plan),
    searchCoursesForPlan(parsePlannerSearch(search.q), plan.semester?.id),
    getPlanSectionState(plan),
    pickerFor ? getSectionPicker(plan, pickerFor) : Promise.resolve(null),
  ]);

  // Checked on every render, so after every action, against the saved plan.
  const report = checkPlanConflicts(plan, events ?? []);
  const calendar = planCalendar({ plan, events: events ?? [], report, week: search.week, today: beirutToday() });

  return (
    <AppShell>
<main data-warm-page data-plan-page data-back-bubble className="flex-1 px-4 pb-6 pt-3 sm:px-6">
      <PlanView
        plan={plan}
        report={report}
        query={parsePlannerSearch(search.q)}
        results={results}
        events={events}
        calendar={calendar}
        sectionState={sectionState}
        picker={picker}
        done={donePlanCourse && what ? { planCourseId: donePlanCourse, what } : null}
      />
    </main>
</AppShell>
  );
}
