import styles from "@/modules/profiles/profile.module.css";

export default function ProfileLoading() {
  return (
    <div className={styles.root} data-warm-page data-narrow-page data-back-bubble>
      <main id="main-content" role="status" aria-label="Loading profile" className={styles.page}>
        <div aria-hidden="true" className={styles.skeleton} style={{ height: 380 }} />
      </main>
    </div>
  );
}
