import { PlanSkeleton } from "@/modules/planner";

/** /calendar finds the current plan, then opens it; this shows meanwhile. */
export default function CalendarLoading() {
  return <PlanSkeleton label="Opening your calendar" />;
}
