import styles from "@/modules/posts/home-feed.module.css";

export default function Loading() {
  return (
    <div className={styles.root} data-home-feed>
      <div className={styles.container}>
        <div className={styles.hero}>
          <div className={styles.skeleton} style={{ width: "min(100%, 560px)", height: 52 }} />
          <div className={styles.skeleton} style={{ width: "100%", maxWidth: 620, height: 60 }} />
          <div className={styles.skeleton} style={{ width: "min(100%, 420px)", height: 44 }} />
        </div>

        <div
          className={styles.cards}
          role="status"
          aria-label="Loading campus feed"
          aria-busy="true"
        >
          <div className={styles.skeletonCard} style={{ flex: "3 1 440px" }} />
          <div className={styles.skeletonCard} />
          <div className={styles.skeletonCard} />
          <div className={styles.skeletonCard} style={{ flex: "3 1 440px" }} />
        </div>
      </div>
    </div>
  );
}
