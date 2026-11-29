import { AppShell } from "@/components/AppShell";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/modules/auth";
import { withSentrySpan } from "@/modules/sentry";
import {
  beirutNow,
  checkPlanConflicts,
  getMyPlan,
  getPlanSectionState,
  getSectionPicker,
  listSavedEventsNear,
  parseCalendarView,
  parsePlannerSearch,
  planCalendar,
  planToday,
  PlanView,
  searchCoursesForPlan,
  SECTION_NOTICES,
  todayAgenda,
} from "@/modules/planner";

export const metadata: Metadata = {
  title: "Semester plan · CampusConnect",
};

type PlanPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    q?: string | string[];
    week?: string | string[];
    view?: string | string[];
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
  const [events, results, sectionState, picker] = await withSentrySpan("planner.plan_page", "function", () =>
    Promise.all([
      listSavedEventsNear(plan),
      searchCoursesForPlan(parsePlannerSearch(search.q), plan.semester?.id),
      getPlanSectionState(plan),
      pickerFor ? getSectionPicker(plan, pickerFor) : Promise.resolve(null),
    ]),
  );

  // Checked on every render, so after every action, against the saved plan.
  const report = checkPlanConflicts(plan, events ?? []);
  // Beirut's date and time now; "Now" and "Next" in the Today view are as of this render.
  const now = beirutNow();
  const view = parseCalendarView(search.view);
  const calendar = planCalendar({ plan, events: events ?? [], report, week: search.week, today: now.date });
  // Built for every view, so switching between Week and Today needs no round trip.
  const today = { agenda: todayAgenda(planToday({ plan, events: events ?? [], report, today: now.date }), now.minute), asOf: now.minute };

  return (
    <AppShell>
<main id="main-content" className="flex-1 bg-[var(--maroon-50)] px-4 py-5 sm:px-6 sm:py-6">
      <PlanView
        plan={plan}
        report={report}
        query={parsePlannerSearch(search.q)}
        results={results}
        events={events}
        calendar={calendar}
        view={view}
        todayAgenda={today}
        sectionState={sectionState}
        picker={picker}
        done={donePlanCourse && what ? { planCourseId: donePlanCourse, what } : null}
      />
    </main>
</AppShell>
  );
}
