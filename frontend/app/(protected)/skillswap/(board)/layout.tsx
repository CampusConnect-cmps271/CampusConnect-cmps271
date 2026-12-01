import { Suspense } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { ArrowLeft } from "lucide-react";
import { BackLink } from "@/modules/navigation/client";
import styles from "@/modules/skillswap/skillswap.module.css";
import { BoardLiveRegion, SkillSwapSearch } from "@/modules/skillswap";

/**
 * The board's frame: the heading, "Offer a skill swap", the search and the
 * live region that announces each search's result count. A layout stays
 * while a new search loads, so focus stays in the search; only the results
 * below (page.tsx) show loading.tsx.
 */
export default function SkillSwapBoardLayout({ children }: LayoutProps<"/skillswap">) {
  return (
    <AppShell>
      <div className={styles.root} data-back-bubble>
      <BackLink href="/home" aria-label="Back to home" title="Back to home" className={styles.backBubble}>
        <ArrowLeft size={20} strokeWidth={1.8} aria-hidden="true" />
      </BackLink>
      <main id="main-content" className="flex-1 px-4 py-6 sm:px-8 sm:py-8 lg:px-12">
        <div className="flex w-full flex-col gap-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-[var(--ink)]">SkillSwap</h1>
              <p className="mt-1 text-sm text-[var(--ink-soft)]">
                Find a student who can teach what you want to learn, and offer something back.
              </p>
            </div>
            <Link
              href="/skillswap/new"
              className="inline-flex min-h-11 items-center rounded-lg bg-[var(--maroon)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--maroon-dark)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)]"
            >
              Offer a skill swap
            </Link>
          </div>

          <Suspense fallback={null}>
            <SkillSwapSearch />
          </Suspense>
          <BoardLiveRegion />

          {children}
        </div>
      </main>
      </div>
    </AppShell>
  );
}
