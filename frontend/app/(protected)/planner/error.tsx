"use client";

import { PlannerErrorState } from "@/modules/planner/client";

export default function PlannerError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <PlannerErrorState
      error={error}
      retry={retry}
      event="planner.page.render_failure"
      title="Your plans couldn't be loaded"
      back={{ href: "/home", label: "Back to home" }}
    />
  );
}
