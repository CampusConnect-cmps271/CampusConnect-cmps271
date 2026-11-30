"use client";

import Link from "next/link";
import { useEffect } from "react";
import styles from "@/modules/communities/communities-page.module.css";

export default function CommunitiesError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Communities page failed:", error);
  }, [error]);

  return (
    <div className={styles.root} data-warm-page data-communities-page data-back-bubble>
      <main id="main-content" className={styles.page}>
        <section role="alert" className={styles.alert}>
          <h1>Communities could not be loaded</h1>
          <p>Something went wrong while loading this page.</p>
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
