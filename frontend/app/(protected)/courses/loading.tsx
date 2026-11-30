import styles from "@/modules/courses/catalogue.module.css";

export default function LoadingCourses() {
  return <div className={styles.root} data-warm-page data-wide-page data-back-bubble>
    <main id="main-content" className={styles.page}>
      <div className={styles.intro}>
        <h1 className={styles.heading}>Course catalogue</h1>
      </div>
      <p role="status" className={styles.lead}>Loading the course catalogue…</p>
    </main>
  </div>;
}
