"use client";

import { CircleCheck } from "lucide-react";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { FOCUS } from "./styles";

const STORAGE_KEY = "planner:resolving";
/** A fix started longer ago than this (a cancelled dialog, an abandoned picker) is forgotten. */
const PENDING_MS = 10 * 60 * 1000;

type Pending = { key: string; names: string; at: number };

function readPending(): Pending | null {
  try {
    const value = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) ?? "null") as Pending | null;
    return value && typeof value.key === "string" && Date.now() - value.at < PENDING_MS ? value : null;
  } catch {
    return null;
  }
}

/**
 * Confirms a conflict fix. A fix control inside carries data-fix (the
 * conflict's key) and data-fix-names; pressing it remembers that conflict for
 * this tab. When the plan re-renders without it, even after the section
 * picker's round trip, this says "Overlap resolved" and moves focus to that
 * message, since the control that was pressed has gone with its conflict.
 */
export function ConflictWatch({ keys, children }: { keys: readonly string[]; children: ReactNode }) {
  const [resolved, setResolved] = useState<string | null>(null);
  const message = useRef<HTMLParagraphElement>(null);
  const current = keys.join("\n");

  useEffect(() => {
    const pending = readPending();
    if (!pending) {
      window.sessionStorage.removeItem(STORAGE_KEY);
      return;
    }
    if (current.split("\n").includes(pending.key)) return;
    window.sessionStorage.removeItem(STORAGE_KEY);
    // Reacting to a fix that just landed, which only the browser knows about.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setResolved(`Overlap resolved: ${pending.names} no longer overlap.`);
  }, [current]);

  useEffect(() => {
    if (resolved) message.current?.focus();
  }, [resolved]);

  const remember = (event: MouseEvent<HTMLDivElement>) => {
    const control = (event.target as Element).closest<HTMLElement>("[data-fix]");
    if (!control?.dataset.fix) return;
    setResolved(null);
    window.sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ key: control.dataset.fix, names: control.dataset.fixNames ?? "They", at: Date.now() } satisfies Pending),
    );
  };

  return (
    <div onClickCapture={remember} className="flex flex-col gap-2">
      <p
        ref={message}
        tabIndex={-1}
        role="status"
        aria-live="polite"
        // Kept in the page (only visually hidden) while empty, so the live region exists before its message.
        className={resolved ? `flex items-center gap-2 text-sm font-semibold text-[var(--success)] ${FOCUS}` : "sr-only"}
      >
        {resolved ? (
          <>
            <CircleCheck aria-hidden="true" className="h-4 w-4 shrink-0" />
            {resolved}
          </>
        ) : null}
      </p>
      {children}
    </div>
  );
}
