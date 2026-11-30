"use client";

import Link from "next/link";
import { useEffect } from "react";
import styles from "@/modules/events/events-page.module.css";

type Props = {
  error: Error & { digest?: string };
  reset: () => void;
};

export default function EventsError({
  error,
  reset,
}: Props) {
  useEffect(() => {
    console.error("Events page failed:", error);
  }, [error]);

  return (
    <div className={styles.root} data-warm-page data-event-page data-back-bubble>
      <main id="main-content" className={styles.page}>
        <section role="alert" className={styles.alert}>
          <h1>Events Could Not Be Loaded</h1>
          <p>Something went wrong while loading the events page.</p>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={reset}
              className={`${styles.pill} ${styles.primary} ${styles.btn}`}
            >
              Try Again
            </button>

            <Link href="/home" className={`${styles.pill} ${styles.soft} ${styles.btn}`}>
              Back to Home
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
