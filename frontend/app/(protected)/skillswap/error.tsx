"use client";

import { SkillSwapErrorState } from "@/modules/skillswap/client";

/** Anything below that failed before its own page could draw: a layout's check. */
export default function SkillSwapError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <SkillSwapErrorState
      error={error}
      retry={retry}
      event="skillswap.page.render_failure"
      title="SkillSwap couldn't be loaded"
      back={{ href: "/home", label: "Back to home" }}
    />
  );
}
