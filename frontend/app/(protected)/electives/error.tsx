"use client";

import { ArrowLeft } from "lucide-react";
import { BackLink } from "@/modules/navigation/client";
import styles from "@/modules/electives/electives.module.css";

export default function ElectivesError({ reset }: { reset: () => void }) {
  return (
    <div className={styles.root} data-warm-page data-electives-page data-back-bubble>
      <main id="main-content" className={styles.page}>
        <BackLink href="/home" aria-label="Back to feed" title="Back to feed" className={styles.backBubble}>
      <ArrowLeft size={20} strokeWidth={1.8} aria-hidden="true" />
    </BackLink>
        <section role="alert" className={styles.card}>
          <h1 className={styles.stepTitle}>Electives are temporarily unavailable</h1>
          <p className={styles.stepText}>Please try again in a moment.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={reset} className={`${styles.pill} ${styles.primary} ${styles.btn}`}>
              Try again
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
