"use client";

import { SkillSwapErrorState } from "@/modules/skillswap/client";

export default function EditSkillSwapError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <SkillSwapErrorState
      error={error}
      retry={retry}
      event="skillswap.edit.render_failure"
      title="Your skill swap couldn't be loaded"
      back={{ href: "/skillswap", label: "Back to SkillSwap" }}
    />
  );
}
