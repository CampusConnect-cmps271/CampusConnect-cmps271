import { markGoing, unmarkGoing } from "../actions";
import { getEventPlannerState } from "../queries";
import { PlannerButton } from "./PlannerButton";

/**
 * For an event's page: once the student has saved the event, lets them mark
 * it as going so it shows on their calendar. Renders
 * nothing for an event they haven't saved. A cancelled event can only be
 * taken off the calendar.
 */
export async function EventGoingControl({ eventId, cancelled = false }: { eventId: string; cancelled?: boolean }) {
  const state = await getEventPlannerState(eventId);

  if (state === null) {
    return (
      <p role="alert" className="text-sm text-[var(--danger)]">
        Whether you&apos;re going couldn&apos;t be loaded. Please reload the page.
      </p>
    );
  }
  if (!state.saved || (cancelled && !state.going)) return null;

  return (
    <section aria-labelledby="event-going-heading" className="rounded-xl border border-[var(--border)] bg-white p-6">
      <h2 id="event-going-heading" className="text-xl font-semibold text-[var(--ink)]">
        Planner calendar
      </h2>
      <p className="mt-2 text-sm text-[var(--ink-soft)]">
        {cancelled
          ? "It's still on your calendar, marked cancelled."
          : state.going
          ? "You're going: it's on your calendar."
          : "Going? Mark it and it shows on your calendar."}
      </p>
      <PlannerButton
        action={state.going ? unmarkGoing : markGoing}
        fields={{ eventId }}
        variant={state.going ? "secondary" : "primary"}
        className="mt-4 items-start"
      >
        {state.going ? "Not going" : "I'm going"}
      </PlannerButton>
    </section>
  );
}
