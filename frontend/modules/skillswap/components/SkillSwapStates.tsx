"use client";

import Link from "next/link";
import { useEffect, type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { BackLink } from "@/modules/navigation/client";
import styles from "../skillswap.module.css";
import { logClient } from "@/modules/logging/client";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "./styles";

type SkillSwapErrorStateProps = {
  error: Error & { digest?: string };
  retry: () => void;
  /** The log event, e.g. "skillswap.board.render_failure". Only the digest is logged. */
  event: string;
  title: string;
  back: { href: string; label: string };
  /**
   * Whether to draw the page around it. The board's layout already draws
   * the page, its header and search, so the board's error is only the card.
   */
  framed?: boolean;
};

/**
 * A SkillSwap page that failed to render: what happened, that posts are
 * safe, Try again and a way out.
 */
export function SkillSwapErrorState({ error, retry, event, title, back, framed = true }: SkillSwapErrorStateProps) {
  useEffect(() => {
    logClient(event, { digest: error.digest ?? null });
  }, [error, event]);

  // The page's own heading when it is the whole page; under SkillSwap otherwise.
  const Heading = framed ? "h1" : "h2";
  const card = (
    <section
      role="alert"
      aria-labelledby="skillswap-error-heading"
      className="mx-auto flex w-full max-w-xl flex-col gap-3 rounded-xl border border-[var(--border)] bg-white p-6 text-center shadow-[var(--shadow-sm)]"
    >
      <Heading id="skillswap-error-heading" className="text-xl font-bold text-[var(--ink)]">
        {title}
      </Heading>
      <p className="text-sm text-[var(--ink-soft)]">This is usually temporary. Your skill swaps are safe.</p>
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
  );

  return framed ? <Page back={back}>{card}</Page> : card;
}

function Page({ children, back }: { children: ReactNode; back: { href: string; label: string } }) {
  return (
    <AppShell>
      <div className={styles.root} data-back-bubble>
        <BackLink href={back.href} aria-label={back.label} title={back.label} className={styles.backBubble}>
          <ArrowLeft size={20} strokeWidth={1.8} aria-hidden="true" />
        </BackLink>
        <main id="main-content" className="flex-1 px-4 py-10">
          {children}
        </main>
      </div>
    </AppShell>
  );
}
