"use client";

import { PlannerErrorState } from "@/modules/planner/client";

export default function CalendarError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <PlannerErrorState
      error={error}
      retry={retry}
      event="planner.calendar.render_failure"
      title="Your calendar couldn't be opened"
      back={{ href: "/planner", label: "All plans" }}
    />
  );
}
