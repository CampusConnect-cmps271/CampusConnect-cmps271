"use client";

import styles from "@/modules/messaging/messages.module.css";

export default function MessagesError({ reset }: { reset: () => void }) {
  return (
    <section role="alert" className={styles.alert}>
      <h2>Messages could not be loaded</h2>
      <p>Something went wrong. Please try again.</p>
      <button type="button" onClick={reset} className={`${styles.pill} ${styles.btn}`}>
        Try again
      </button>
    </section>
  );
}
