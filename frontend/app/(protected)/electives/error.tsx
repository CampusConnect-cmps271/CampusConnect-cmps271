"use client";

import Link from "next/link";
import styles from "@/modules/electives/electives.module.css";

export default function ElectivesError({ reset }: { reset: () => void }) {
  return (
    <div className={styles.root} data-warm-page data-electives-page data-back-bubble>
      <main id="main-content" className={styles.page}>
        <section role="alert" className={styles.card}>
          <h1 className={styles.stepTitle}>Electives are temporarily unavailable</h1>
          <p className={styles.stepText}>Please try again in a moment.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={reset} className={`${styles.pill} ${styles.primary} ${styles.btn}`}>
              Try again
            </button>
            <Link href="/home" className={`${styles.pill} ${styles.soft} ${styles.btn}`}>
              Back to feed
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
