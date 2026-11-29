"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AppShell } from "@/components/AppShell";
import { logClient } from "@/modules/logging/client";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "./styles";

type PageErrorStateProps = {
  error: Error & { digest?: string };
  retry: () => void;
  /** The log event, e.g. "messaging.inbox.render_failure". Only the digest is logged. */
  event: string;
  title: string;
  /** What is safe, in one sentence. */
  reassurance: string;
  back: { href: string; label: string };
};

/**
 * A messages or notifications page that failed to render: what happened,
 * that nothing was lost, Try again and a way out. Shared by both modules'
 * error.tsx files through "@/modules/messaging/client".
 */
export function PageErrorState({ error, retry, event, title, reassurance, back }: PageErrorStateProps) {
  useEffect(() => {
    logClient(event, { digest: error.digest ?? null });
  }, [error, event]);

  return (
    <AppShell>
      <main id="main-content" className="flex-1 px-4 py-10">
        <section
          role="alert"
          aria-labelledby="page-error-heading"
          className="mx-auto flex max-w-xl flex-col gap-3 rounded-xl border border-[var(--border)] bg-white p-6 text-center shadow-[var(--shadow-sm)]"
        >
          <h1 id="page-error-heading" className="text-xl font-bold text-[var(--ink)]">
            {title}
          </h1>
          <p className="text-sm text-[var(--ink-soft)]">This is usually temporary. {reassurance}</p>
          {error.digest ? <p className="text-xs text-[var(--ink-soft)]">Error code: {error.digest}</p> : null}
          <div className="flex flex-wrap justify-center gap-3">
            <button type="button" onClick={() => retry()} className={PRIMARY_BUTTON}>
              Try again
            </button>
            <Link href={back.href} className={SECONDARY_BUTTON}>
              {back.label}
            </Link>
          </div>
        </section>
      </main>
    </AppShell>
  );
}
