import { BackLink } from "@/modules/navigation/components/BackLink";
import { ArrowLeft } from "lucide-react";
import EventCreateForm from "@/modules/events/EventCreateForm";
import styles from "@/modules/events/events-page.module.css";

export default function NewEventPage() {
  return (
    <div className={styles.root} data-warm-page data-narrow-page data-back-bubble>
      <main className={`${styles.page} ${styles.narrow}`}>
        <BackLink href="/home" aria-label="Back to home" title="Back to home" className={styles.backBubble}>
          <ArrowLeft size={20} strokeWidth={1.8} aria-hidden="true" />
        </BackLink>

        <h1 className={styles.heading}>Create an Event</h1>

        <div className={`${styles.sheet} ${styles.formScope}`}>
          <EventCreateForm />
        </div>
      </main>
    </div>
  );
}
