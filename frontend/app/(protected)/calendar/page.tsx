import { redirect } from "next/navigation";
import { requireUser } from "@/modules/auth";
import { beirutToday, listMyPlans, parseCalendarView } from "@/modules/planner";

/**
 * The calendar lives on each plan's page. Old links land on the plan whose
 * term covers today, else the next one, else the plan list; ?view=today
 * carries over, so /calendar?view=today opens today's agenda.
 */
export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ view?: string | string[] }> }) {
  await requireUser();
  const view = parseCalendarView((await searchParams).view);
  const today = beirutToday();
  const plans = await listMyPlans();
  const plan =
    plans.find((candidate) => candidate.starts_on <= today && today <= candidate.ends_on) ??
    plans.find((candidate) => candidate.starts_on > today);
  redirect(plan ? `/planner/${plan.id}${view === "today" ? "?view=today" : ""}#calendar` : "/planner");
}
