"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AppShell } from "@/components/AppShell";
import { logClient } from "@/modules/logging/client";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "./FormBits";

type PlannerErrorStateProps = {
  error: Error & { digest?: string };
  retry: () => void;
  /** The log event, e.g. "planner.plan.render_failure". Only the digest is logged. */
  event: string;
  title: string;
  /** Where else to go: the plan list, or home. */
  back: { href: string; label: string };
};

/**
 * A planner page that failed to render: what happened, that nothing was
 * lost, and two ways on. Focus goes to the heading, so it is read first.
 */
export function PlannerErrorState({ error, retry, event, title, back }: PlannerErrorStateProps) {
  useEffect(() => {
    logClient(event, { digest: error.digest ?? null });
  }, [error, event]);

  return (
    <AppShell>
      <main id="main-content" className="flex-1 bg-white px-4 py-10">
        <section role="alert" aria-labelledby="planner-error-heading" className="mx-auto flex max-w-xl flex-col gap-3 rounded-xl border border-[var(--border)] p-6 text-center">
          <h1 id="planner-error-heading" className="text-xl font-bold text-[var(--ink)]">
            {title}
          </h1>
          <p className="text-sm text-[var(--ink-soft)]">This is usually temporary. Your saved plans are safe.</p>
          {error.digest ? <p className="text-xs text-[var(--ink-soft)]">Error code: {error.digest}</p> : null}
          <div className="flex flex-wrap justify-center gap-3">
            <button type="button" onClick={() => retry()} className={PRIMARY_BUTTON}>
              Try again
            </button>
            <Link href={back.href} className={`inline-flex items-center ${SECONDARY_BUTTON}`}>
              {back.label}
            </Link>
          </div>
        </section>
      </main>
    </AppShell>
  );
}
