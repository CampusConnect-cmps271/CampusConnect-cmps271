import styles from "@/modules/electives/electives.module.css";

export default function ElectivesLoading() {
  return (
    <div className={styles.root} data-warm-page data-electives-page data-back-bubble>
      <main id="main-content" className={styles.page} role="status" aria-label="Loading electives">
        <h1 className={styles.heading}>
          Find your next <span className={styles.accent}>elective</span>
        </h1>
        <div className={styles.skeleton} aria-hidden="true" />
        <div className={styles.skeleton} style={{ height: 240 }} aria-hidden="true" />
      </main>
    </div>
  );
}
