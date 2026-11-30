"use client";

import { useState } from "react";

/** A two-state control that flips at once and rolls back if the server refuses. */
export function useToggle(initial: boolean, run: (next: boolean) => Promise<{ error?: string }>) {
  const [on, setOn] = useState(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function toggle(onSettled?: () => void) {
    if (pending) return;
    const before = on;
    setPending(true);
    setError("");
    setOn(!before);
    try {
      const result = await run(!before);
      if (result.error) throw new Error(result.error);
      onSettled?.();
    } catch (caught) {
      setOn(before);
      setError(caught instanceof Error && caught.message ? caught.message : "Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }
  return { on, pending, error, toggle };
}
