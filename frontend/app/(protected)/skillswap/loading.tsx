import styles from "@/modules/skillswap/skillswap.module.css";

export default function SkillSwapLoading() {
  return (
    <div className={styles.root} data-warm-page data-wide-page data-back-bubble>
      <main className={styles.page} role="status" aria-label="Loading SkillSwap">
        <h1 className={styles.heading}>SkillSwap</h1>
        <div className={styles.skeleton} style={{ height: 110 }} aria-hidden="true" />
        <div className={styles.grid} aria-hidden="true">
          <div className={styles.skeleton} />
          <div className={styles.skeleton} />
        </div>
      </main>
    </div>
  );
}
