"use client";

import { SkillSwapErrorState } from "@/modules/skillswap/client";

/** Under the board's heading and search, which still work. */
export default function SkillSwapBoardError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <SkillSwapErrorState
      error={error}
      retry={retry}
      event="skillswap.board.render_failure"
      title="Skill swaps couldn't be loaded"
      back={{ href: "/home", label: "Back to home" }}
      framed={false}
    />
  );
}
