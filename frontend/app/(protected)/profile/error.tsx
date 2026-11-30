"use client";

import styles from "@/modules/profiles/profile.module.css";

export default function ProfileError({ reset }: { reset: () => void }) {
  return (
    <div className={styles.root} data-warm-page data-narrow-page>
      <main id="main-content" className={styles.page}>
        <section role="alert" className={styles.alert}>
          <h1>This profile could not be loaded</h1>
          <p>Something went wrong. Please try again.</p>
          <button type="button" onClick={reset} className={`${styles.primary} ${styles.btn}`}>
            Try again
          </button>
        </section>
      </main>
    </div>
  );
}
