"use client";

import { useMemo } from "react";
import { weekDates, type CalendarWeekData } from "../calendar";
import { previewSlots, previewWeeks } from "../preview";
import { CalendarLegend } from "./CalendarLegend";
import { usePlanPage } from "./PlanPageContext";
import { WeekBoard } from "./WeekBoard";

/**
 * The planner's week (SCRUM-303 follow-up): one typical week of the term,
 * every class on its weekday, Monday to Sunday, whatever day classes start.
 * Planning never touches the calendar, so it holds only the plan's classes,
 * and the section being chosen is previewed on it.
 */
export function TypicalWeek({ week }: { week: CalendarWeekData }) {
  const preview = usePlanPage()?.preview ?? null;
  const dates = useMemo(() => weekDates(week.monday), [week.monday]);
  const range = useMemo(() => ({ starts_on: dates[0], ends_on: dates[6] }), [dates]);
  const shown = useMemo(() => {
    if (!preview) return week;
    return previewWeeks([week], previewSlots(range, preview), preview)[0];
  }, [preview, range, week]);

  return (
    <section id="calendar" aria-labelledby="calendar-heading" className="flex scroll-mt-24 flex-col gap-3">
      <h2 id="calendar-heading" className="text-xl font-bold text-[var(--ink)]">
        Your week
      </h2>
      <CalendarLegend planner preview={preview !== null} />
      <WeekBoard typical dates={dates} today="" days={shown.days} />
    </section>
  );
}
