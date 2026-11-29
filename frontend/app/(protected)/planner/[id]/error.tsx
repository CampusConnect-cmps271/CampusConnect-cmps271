"use client";

import { PlannerErrorState } from "@/modules/planner/client";

export default function PlanError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <PlannerErrorState
      error={error}
      retry={retry}
      event="planner.plan.render_failure"
      title="This plan couldn't be loaded"
      back={{ href: "/planner", label: "All plans" }}
    />
  );
}
