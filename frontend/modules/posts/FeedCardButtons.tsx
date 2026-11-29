"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toggleSavedPost } from "@/modules/saved/actions";
import { togglePostUpvote } from "./upvote-actions";
import styles from "./home-feed.module.css";

const ICON = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

/** Flips at once and rolls back if the server refuses. */
function useToggle(initial: boolean, run: () => Promise<{ error?: string } & Record<string, unknown>>) {
  const [on, setOn] = useState(initial);
  const [pending, setPending] = useState(false);
  async function toggle(onSettled?: () => void) {
    if (pending) return;
    const before = on;
    setPending(true);
    setOn(!before);
    try {
      const result = await run();
      if (result.error) throw new Error(result.error);
      onSettled?.();
    } catch {
      setOn(before);
    } finally {
      setPending(false);
    }
  }
  return { on, pending, toggle };
}

export function VoteButton({ postId, title, count, voted, lead }: {
  postId: string; title: string; count: number; voted: boolean; lead: boolean;
}) {
  const { on, pending, toggle } = useToggle(voted, () => togglePostUpvote(postId));
  // The count shown is the server's count with this student's vote added or removed.
  const shown = count + (on ? 1 : 0) - (voted ? 1 : 0);
  return (
    <button
      type="button"
      onClick={() => void toggle()}
      disabled={pending}
      aria-pressed={on}
      aria-label={`Upvote ${title}, ${shown} votes`}
      className={`${styles.vote} ${on ? (lead ? styles.voteOnLead : styles.voteOn) : ""}`}
    >
      <svg {...ICON}><path d="M12 19V5M6 11l6-6 6 6" /></svg>
      <span>{shown}</span>
    </button>
  );
}

export function PinButton({ postId, title, pinned, refreshOnChange }: {
  postId: string; title: string; pinned: boolean; refreshOnChange: boolean;
}) {
  const router = useRouter();
  const { on, pending, toggle } = useToggle(pinned, () => toggleSavedPost(postId));
  return (
    <button
      type="button"
      onClick={() => void toggle(refreshOnChange ? () => router.refresh() : undefined)}
      disabled={pending}
      aria-pressed={on}
      aria-label={`${on ? "Unpin" : "Pin"} ${title}`}
      className={`${styles.pin} ${on ? styles.pinOn : ""}`}
    >
      <svg {...ICON}><path d="M12 17v5M9 3h6l-1 7 3 4H7l3-4z" /></svg>
    </button>
  );
}
