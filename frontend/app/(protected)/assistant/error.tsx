"use client";

import Link from "next/link";
import styles from "@/modules/campus-assistant/components/assistant.module.css";

export default function AssistantError({ reset }: { reset: () => void }) {
  return (
    <div className={styles.root} data-warm-page data-narrow-page data-back-bubble>
      <main id="main-content" className={styles.page}>
        <section role="alert" className={styles.alertPage}>
          <h1>The assistant could not be loaded</h1>
          <p>Something went wrong. Please try again.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={reset} className={`${styles.newChat} ${styles.btn}`}>
              Try again
            </button>
            <Link href="/home" className={`${styles.newChat} ${styles.btn}`} style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}>
              Back to home
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
