import styles from "@/modules/events/events-page.module.css";

export default function EventsLoading() {
  return (
    <div className={styles.root} data-warm-page data-event-page data-back-bubble>
      <main id="main-content"
        className={styles.page}
        role="status"
        aria-label="Loading campus events"
      >
        <h1 className={styles.heading}>Campus Events</h1>

        <div className={styles.grid} aria-hidden="true">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className={styles.skeleton} />
          ))}
        </div>
      </main>
    </div>
  );
}
