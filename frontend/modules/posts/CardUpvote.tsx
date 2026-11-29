"use client";

import { useState } from "react";
import { ArrowBigUp } from "lucide-react";
import { togglePostUpvote } from "./upvote-actions";

type CardUpvoteProps = {
  postId: string;
  initialCount: number;
  initiallyUpvoted: boolean;
};

/** The upvote control on a feed card: updates at once and rolls back if the server refuses. */
export function CardUpvote({ postId, initialCount, initiallyUpvoted }: CardUpvoteProps) {
  const [count, setCount] = useState(initialCount);
  const [upvoted, setUpvoted] = useState(initiallyUpvoted);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function toggle() {
    if (pending) return;
    const before = { count, upvoted };
    setPending(true);
    setError("");
    setUpvoted(!before.upvoted);
    setCount(before.count + (before.upvoted ? -1 : 1));
    try {
      const result = await togglePostUpvote(postId);
      if (result.error) throw new Error(result.error);
    } catch {
      setUpvoted(before.upvoted);
      setCount(before.count);
      setError("Couldn't update. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        aria-pressed={upvoted}
        aria-label={`Upvote, ${count} upvotes`}
        title={upvoted ? "Remove upvote" : "Upvote"}
        className={`inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 hover:bg-[var(--maroon-100)] disabled:opacity-60 ${
          upvoted ? "text-[var(--maroon)]" : "text-[var(--ink-soft)]"
        }`}
      >
        <ArrowBigUp size={16} aria-hidden="true" fill={upvoted ? "currentColor" : "none"} />
        {count}
      </button>
      {error && <span role="alert" className="text-[var(--danger)]">{error}</span>}
    </span>
  );
}
