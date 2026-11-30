import styles from "@/modules/messaging/messages.module.css";

/** Shown in the thread's place while a conversation loads; the list stays. */
export default function MessagesLoading() {
  return (
    <div role="status" aria-label="Loading messages" className={styles.thread}>
      <div className={styles.skeleton} style={{ height: 68, borderRadius: 0 }} aria-hidden="true" />
      <div className={styles.log} aria-hidden="true">
        <div className={styles.skeleton} style={{ height: 44, width: "55%" }} />
        <div className={styles.skeleton} style={{ height: 44, width: "45%", alignSelf: "flex-end" }} />
      </div>
    </div>
  );
}
