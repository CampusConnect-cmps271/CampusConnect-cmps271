import { AppShell } from "@/components/AppShell";
import type { Metadata } from "next";
import { requireUser } from "@/modules/auth";
import {
  beirutNow,
  calendarWeekLabel,
  checkPlanConflicts,
  getMyCalendar,
  linkClassesToPlans,
  MyCalendar,
  parseCalendarView,
  planCalendar,
  planToday,
  todayAgenda,
} from "@/modules/planner";

export const metadata: Metadata = {
  title: "Calendar · CampusConnect",
};

type CalendarPageProps = {
  searchParams: Promise<{ week?: string | string[]; view?: string | string[] }>;
};

/**
 * The student's real calendar (SCRUM-303 follow-up): the semesters they
 * added from the planner, their own items and the events they're going to.
 */
export default async function CalendarPage({ searchParams }: CalendarPageProps) {
  await requireUser();
  const search = await searchParams;
  // Beirut's date and time now; "Now" and "Next" in the Today view are as of this render.
  const now = beirutNow();
  const { plan, terms, events } = await getMyCalendar(now.date);
  const report = checkPlanConflicts(plan, events ?? []);
  const view = parseCalendarView(search.view);
  const built = planCalendar({
    plan,
    events: events ?? [],
    report,
    week: search.week,
    today: now.date,
    label: (monday) => calendarWeekLabel(monday, terms),
  });
  // A class opens the plan it came from.
  const weeks = built.weeks.map((week) => ({ ...week, days: week.days.map((day) => linkClassesToPlans(day, terms)) }));
  const calendar = { ...built, weeks, days: weeks.find((week) => week.monday === built.monday)?.days ?? [] };
  const todayEntries = linkClassesToPlans(planToday({ plan, events: events ?? [], report, today: now.date }), terms);
  const today = { agenda: todayAgenda(todayEntries, now.minute), asOf: now.minute };

  return (
    <AppShell>
      <main id="main-content" className="flex-1 bg-[var(--maroon-50)] px-4 py-5 sm:px-6 sm:py-6">
        <MyCalendar plan={plan} terms={terms} report={report} events={events} calendar={calendar} view={view} todayAgenda={today} />
      </main>
    </AppShell>
  );
}
