"use client";

import Link from "next/link";
import styles from "@/modules/skillswap/skillswap.module.css";

export default function SkillSwapError({ reset }: { reset: () => void }) {
  return (
    <div className={styles.root} data-warm-page data-wide-page data-back-bubble>
      <main className={styles.page}>
        <section role="alert" className={styles.alert}>
          <h1>SkillSwap could not be loaded</h1>
          <p>Something went wrong. Please try again.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={reset} className={`${styles.pill} ${styles.primary} ${styles.btn}`}>
              Try again
            </button>
            <Link href="/home" className={`${styles.pill} ${styles.soft} ${styles.btn}`}>
              Back to home
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
