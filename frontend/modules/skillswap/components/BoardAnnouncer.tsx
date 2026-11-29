"use client";

import { useEffect, useSyncExternalStore } from "react";

/**
 * The board's result count, announced. A new search shows loading.tsx and
 * then a new page, so a live region inside the page would be replaced
 * rather than updated, and screen readers don't reliably read a region that
 * arrives already filled. The region lives in the board's layout, which
 * stays; the page tells it what to say.
 */
let message = "";
const listeners = new Set<() => void>();

function say(next: string) {
  message = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** In the layout: an off-screen polite live region. */
export function BoardLiveRegion() {
  const text = useSyncExternalStore(subscribe, () => message, () => "");
  useEffect(() => () => say(""), []);
  return (
    <p role="status" className="sr-only">
      {text}
    </p>
  );
}

/** In the page: what the region should say for these results. */
export function AnnounceResults({ text }: { text: string }) {
  useEffect(() => {
    say(text);
  }, [text]);
  return null;
}
