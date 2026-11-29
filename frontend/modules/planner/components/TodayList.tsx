"use client";

import { Clock, Plus } from "lucide-react";
import type { TodayAgenda } from "../today";
import { timeFromMinutes } from "../time";
import { usePlanPage } from "./PlanPageContext";
import { PRIMARY_ACTION } from "./styles";
import { EntryRow } from "./WeekBoard";

type TodayListProps = {
  /** Beirut's date today. */
  today: string;
  agenda: TodayAgenda;
  /** The Beirut minute the page was drawn at: "Now" is as of then. */
  asOf: number;
  /** Where today falls against the plan's classes, e.g. "Before classes start". */
  termNote: string | null;
};

/**
 * The Beirut day in time order: what is on now and what comes next, then
 * every entry, with the week view's names and conflict marks.
 */
export function TodayList({ today, agenda, asOf, termNote }: TodayListProps) {
  const page = usePlanPage();
  const next = agenda.next;

  return (
    <div className="flex flex-col gap-3">
      {agenda.now.length || next || agenda.over ? (
        <div className="flex flex-col gap-1 rounded-xl border border-[var(--border)] bg-white px-4 py-3 text-sm text-[var(--ink)] shadow-[var(--shadow-sm)]">
          {agenda.now.length ? (
            <p className="flex flex-wrap items-baseline gap-x-1.5">
              <Clock aria-hidden="true" className="h-4 w-4 self-center text-[var(--maroon)]" />
              <span className="font-semibold">Now</span>
              <span className="text-xs text-[var(--ink-soft)]">
                (as of <time dateTime={`${today}T${timeFromMinutes(asOf)}`}>{timeFromMinutes(asOf)}</time>):
              </span>
              {agenda.now.map((entry, index) => (
                <span key={entry.key}>
                  {index ? "; " : ""}
                  {entry.label} until <time dateTime={`${today}T${timeFromMinutes(Math.min(entry.end_minute ?? 0, 1439))}`}>{timeFromMinutes(entry.end_minute ?? 0)}</time>
                </span>
              ))}
            </p>
          ) : null}
          {next ? (
            <p>
              <span className="font-semibold">Next:</span> {next.label} at{" "}
              <time dateTime={`${today}T${timeFromMinutes(next.start_minute ?? 0)}`}>{timeFromMinutes(next.start_minute ?? 0)}</time>
            </p>
          ) : agenda.over ? (
            <p>Nothing else today.</p>
          ) : null}
        </div>
      ) : null}

      {agenda.entries.length ? (
        <ol aria-label="Today" className="flex flex-col gap-1.5">
          {agenda.entries.map((entry) => (
            <li key={entry.key}>
              <EntryRow entry={entry} />
            </li>
          ))}
        </ol>
      ) : (
        <div className="flex flex-col gap-1 rounded-xl border border-dashed border-[var(--border)] bg-white px-4 py-6 text-center text-sm text-[var(--ink-soft)]">
          <p className="font-semibold text-[var(--ink)]">Nothing on your calendar today.</p>
          {termNote ? <p>{termNote}.</p> : null}
        </div>
      )}

      {page?.usable(today) ? (
        <button type="button" onClick={() => page.openAdd(today, null)} className={`self-start ${PRIMARY_ACTION}`}>
          <Plus aria-hidden="true" className="h-4 w-4" /> Add an item today
        </button>
      ) : null}
    </div>
  );
}
