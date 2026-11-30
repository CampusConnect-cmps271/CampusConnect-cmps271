import styles from "@/modules/campus-assistant/components/assistant.module.css";

export default function AssistantLoading() {
  return (
    <div className={styles.root} data-warm-page data-narrow-page data-back-bubble>
      <main id="main-content" className={styles.page} role="status" aria-label="Loading the assistant">
        <div className={styles.skeleton} style={{ height: 150 }} aria-hidden="true" />
        <div className={styles.skeleton} style={{ height: 76, borderRadius: 30 }} aria-hidden="true" />
      </main>
    </div>
  );
}
