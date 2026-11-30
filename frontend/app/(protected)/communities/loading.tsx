import styles from "@/modules/communities/communities-page.module.css";

export default function CommunitiesLoading() {
  return (
    <div className={styles.root} data-warm-page data-communities-page data-back-bubble>
      <main id="main-content" className={styles.page} role="status" aria-label="Loading communities">
        <div className={styles.top}>
          <h1 className={styles.heading}>Communities</h1>
        </div>
        <div className={styles.skeleton} style={{ height: 48, borderRadius: 999 }} aria-hidden="true" />
        <div className={styles.feedLayout} aria-hidden="true">
          <div className={styles.skeleton} style={{ flex: "1 1 240px", height: 160 }} />
          <div style={{ flex: "999 1 480px", display: "flex", flexDirection: "column", gap: 12 }}>
            <div className={styles.skeleton} />
            <div className={styles.skeleton} />
            <div className={styles.skeleton} />
          </div>
        </div>
      </main>
    </div>
  );
}
