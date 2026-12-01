import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { ArrowLeft } from "lucide-react";
import { BackLink } from "@/modules/navigation/client";
import styles from "@/modules/skillswap/skillswap.module.css";

/** A skill swap that doesn't exist, was deleted, or isn't yours to edit. */
export default function SkillSwapNotFound() {
  return (
    <AppShell>
      <div className={styles.root} data-back-bubble>
      <BackLink href="/skillswap" aria-label="SkillSwap board" title="SkillSwap board" className={styles.backBubble}>
        <ArrowLeft size={20} strokeWidth={1.8} aria-hidden="true" />
      </BackLink>
      <main id="main-content" className="flex-1 px-4 py-10">
        <section className="mx-auto flex max-w-xl flex-col items-center gap-3 rounded-xl border border-[var(--border)] bg-white p-6 text-center text-[var(--ink)] shadow-[var(--shadow-sm)]">
          <h1 className="text-xl font-bold">This skill swap isn&apos;t available</h1>
          <p className="text-sm text-[var(--ink-soft)]">It may have been deleted, or it isn&apos;t yours to edit.</p>
          <Link
            href="/skillswap"
            className="inline-flex min-h-11 items-center rounded-lg bg-[var(--maroon)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--maroon-dark)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)]"
          >
            Back to SkillSwap
          </Link>
        </section>
      </main>
      </div>
    </AppShell>
  );
}
