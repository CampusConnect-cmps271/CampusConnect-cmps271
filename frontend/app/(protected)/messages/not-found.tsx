import Link from "next/link";
import { MessageCircleOff } from "lucide-react";
import { AppShell } from "@/components/AppShell";

/** An unknown, removed or someone else's conversation (from its layout's check): all look the same. */
export default function ConversationNotFound() {
  return (
    <AppShell>
      <main id="main-content" className="flex-1 px-4 py-10">
        <section className="mx-auto flex max-w-xl flex-col items-center gap-3 rounded-xl border border-[var(--border)] bg-white p-6 text-center shadow-[var(--shadow-sm)]">
          <MessageCircleOff aria-hidden="true" className="size-8 text-[var(--maroon)]" />
          <h1 className="text-xl font-bold text-[var(--ink)]">This conversation isn&apos;t available</h1>
          <p className="text-sm text-[var(--ink-soft)]">It may have been removed, or the link is wrong.</p>
          <Link
            href="/messages"
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--maroon)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--maroon-dark)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)]"
          >
            Back to inbox
          </Link>
        </section>
      </main>
    </AppShell>
  );
}
