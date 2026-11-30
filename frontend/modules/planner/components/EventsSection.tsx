import Link from "next/link";
import { markGoing, unmarkGoing } from "../actions";
import { formatEventWhen } from "../calendar";
import type { PlannerEvent } from "../types";
import { PlanPillButton } from "./PlanPillButton";
import styles from "./plan.module.css";

type EventsSectionProps = {
  /** Saved events near the term; null when they couldn't be read. */
  events: readonly PlannerEvent[] | null;
  /** Ids of going events that overlap something. */
  conflicting: ReadonlySet<string>;
};

/**
 * The student's saved events near the plan's term. Those marked as going
 * are on the calendar and in the conflict check.
 */
export function EventsSection({ events, conflicting }: EventsSectionProps) {
  return (
    <section aria-labelledby="planner-events-heading" className={styles.card}>
      <div className={styles.cardRow}>
        <h2 id="planner-events-heading" className={styles.sectionHeading}>
          Events
        </h2>
        <Link href="/events" className={`${styles.pill} ${styles.blue} ${styles.btn}`}>
          Find events
        </Link>
      </div>

      {events === null ? (
        <p role="alert" className={styles.error}>
          Your saved events couldn&apos;t be loaded. Reload the page to try again.
        </p>
      ) : events.length === 0 ? (
        <p className={styles.muted}>No saved events around this term.</p>
      ) : (
        <ul className={styles.events}>
          {events.map((event) => {
            const conflict = conflicting.has(event.id);
            return (
              <li
                key={event.id}
                id={`event-${event.id}`}
                className={`${styles.event} ${conflict ? styles.eventConflict : event.going ? styles.eventGoing : ""}`}
              >
                <div className={styles.eventBody}>
                  <Link href={`/events/${event.id}`}>{event.title}</Link>
                  <p>
                    {formatEventWhen(event)} · {event.location}
                  </p>
                  {conflict ? <p className={styles.conflictText}>Overlaps something else</p> : null}
                </div>
                {event.going ? (
                  <PlanPillButton action={unmarkGoing} fields={{ eventId: event.id }} label={`Not going to ${event.title}`} className="shrink-0">
                    Not going
                  </PlanPillButton>
                ) : (
                  <PlanPillButton action={markGoing} fields={{ eventId: event.id }} label={`Going to ${event.title}`} variant="primary" className="shrink-0">
                    I&apos;m going
                  </PlanPillButton>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
