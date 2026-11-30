import { Ban, Bookmark, CalendarHeart, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { markGoing, unmarkGoing } from "../actions";
import { formatEventWhen } from "../calendar";
import type { PlannerEvent } from "../types";
import { PlannerButton } from "./PlannerButton";
import { FOCUS, PANEL, PANEL_HEADING, TARGET } from "./styles";

type EventsSectionProps = {
  /** Saved events around the calendar's weeks; null when they couldn't be read. */
  events: readonly PlannerEvent[] | null;
  /** Ids of going events that overlap something. */
  conflicting: ReadonlySet<string>;
};

/**
 * The student's saved events around the calendar's weeks. Those marked as
 * going are on the calendar and in the conflict check; the badge says which, in
 * words and an icon.
 */
export function EventsSection({ events, conflicting }: EventsSectionProps) {
  return (
    <section aria-labelledby="planner-events-heading" className={PANEL}>
      <div className="flex items-center justify-between gap-2">
        <h2 id="planner-events-heading" className={PANEL_HEADING}>
          Events
        </h2>
        <Link href="/events" className={`inline-flex ${TARGET} items-center text-sm font-medium text-[var(--maroon)] hover:underline ${FOCUS}`}>
          Find events
        </Link>
      </div>

      {events === null ? (
        <p role="alert" className="text-sm text-[var(--danger)]">
          Your saved events couldn&apos;t be loaded. Reload the page to try again.
        </p>
      ) : events.length === 0 ? (
        <p className="text-sm text-[var(--ink-soft)]">
          No saved events around these weeks. Save one from{" "}
          <Link href="/events" className="font-medium text-[var(--maroon)] underline">
            Events
          </Link>{" "}
          and it appears here; mark it as going to put it on your calendar.
        </p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {events.map((event) => {
            const conflict = conflicting.has(event.id);
            const Badge = event.cancelled ? Ban : event.going ? CalendarHeart : Bookmark;
            return (
              <li
                key={event.id}
                id={`event-${event.id}`}
                className={`flex scroll-mt-24 flex-wrap items-center gap-2 rounded-lg border-l-[3px] px-2.5 py-2 ${
                  conflict
                    ? "border-[var(--danger)] bg-[var(--danger-50)]"
                    : event.going
                      ? "border-[var(--plan-event)] bg-[var(--plan-event-50)]"
                      : "border-[var(--border)] bg-[var(--maroon-50)]"
                }`}
              >
                <div className="min-w-0 flex-1 text-xs text-[var(--ink)]">
                  <Link
                    href={`/events/${event.id}`}
                    className={`text-sm font-semibold text-[var(--ink)] hover:text-[var(--maroon)] hover:underline ${event.cancelled ? "line-through" : ""}`}
                  >
                    {event.title}
                  </Link>
                  <p className="text-[var(--ink-soft)]">
                    <time dateTime={event.starts_at}>{formatEventWhen(event)}</time> · {event.location}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 font-semibold">
                    <span className={`inline-flex items-center gap-1 ${event.cancelled ? "text-[var(--danger)]" : ""}`}>
                      <Badge aria-hidden="true" className="h-3.5 w-3.5" />
                      {event.cancelled ? "Cancelled" : event.going ? "Going: on your calendar" : "Saved: not on your calendar"}
                    </span>
                    {conflict ? (
                      <span className="inline-flex items-center gap-1 text-[var(--danger)]">
                        <TriangleAlert aria-hidden="true" className="h-3.5 w-3.5" />
                        Overlaps something else
                      </span>
                    ) : null}
                  </p>
                </div>
                {event.going ? (
                  <PlannerButton
                    action={unmarkGoing}
                    fields={{ eventId: event.id }}
                    label={`Not going to ${event.title}`}
                    successMessage={`You're no longer going to ${event.title}.`}
                    className="shrink-0"
                  >
                    Not going
                  </PlannerButton>
                ) : event.cancelled ? null : (
                  <PlannerButton
                    action={markGoing}
                    fields={{ eventId: event.id }}
                    label={`Going to ${event.title}`}
                    successMessage={`You're going to ${event.title}: it's on your calendar.`}
                    variant="primary"
                    className="shrink-0"
                  >
                    I&apos;m going
                  </PlannerButton>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
