"use client";

import { SkillSwapErrorState } from "@/modules/skillswap/client";

export default function NewSkillSwapError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <SkillSwapErrorState
      error={error}
      retry={retry}
      event="skillswap.new.render_failure"
      title="The skill swap form couldn't be loaded"
      back={{ href: "/skillswap", label: "Back to SkillSwap" }}
    />
  );
}
