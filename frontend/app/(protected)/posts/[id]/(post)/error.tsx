"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AppShell } from "@/components/AppShell";
import { logClient } from "@/modules/logging/client";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)]";

export default function PostError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    logClient("posts.page.render_failure", { digest: error.digest ?? null });
  }, [error]);

  return (
    <AppShell>
      <main id="main-content" className="flex-1 px-4 py-10">
        <section
          role="alert"
          aria-labelledby="post-error-heading"
          className="mx-auto flex max-w-xl flex-col gap-3 rounded-xl border border-[var(--border)] bg-white p-6 text-center text-[var(--ink)] shadow-[var(--shadow-sm)]"
        >
          <h1 id="post-error-heading" className="text-xl font-bold">This post couldn&apos;t be loaded</h1>
          <p className="text-sm text-[var(--ink-soft)]">This is usually temporary. The post and its comments are safe.</p>
          {error.digest ? <p className="text-xs text-[var(--ink-soft)]">Error code: {error.digest}</p> : null}
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => retry()}
              className={`inline-flex min-h-11 items-center rounded-lg bg-[var(--maroon)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--maroon-dark)] ${FOCUS}`}
            >
              Try again
            </button>
            <Link
              href="/home"
              className={`inline-flex min-h-11 items-center rounded-lg border border-[var(--border)] bg-white px-4 py-2 text-sm font-semibold text-[var(--maroon)] hover:bg-[var(--maroon-50)] ${FOCUS}`}
            >
              Back to home
            </Link>
          </div>
        </section>
      </main>
    </AppShell>
  );
}
