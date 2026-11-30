import Link from "next/link";
import { CALENDAR_ITEM_DATES, mondayOf, type CalendarEntry, type CalendarTerm, type CalendarView, type CalendarWeekData } from "../calendar";
import type { ConflictReport } from "../conflicts";
import { formatTermDate } from "../terms";
import type { TodayAgenda } from "../today";
import type { PlanDetails, PlannerEvent } from "../types";
import { CalendarWeek } from "./CalendarWeek";
import { EventsSection } from "./EventsSection";
import { PlannerTabs } from "./PlannerTabs";
import { PlanPageProvider } from "./PlanPageContext";
import { FOCUS, PANEL, PANEL_HEADING, TARGET } from "./styles";
import { TimeZoneNote } from "./TimeZoneNote";

type MyCalendarProps = {
  /** The calendar as one "plan": committed classes and the student's own items (calendarPlan). */
  plan: PlanDetails;
  terms: readonly CalendarTerm[];
  report: ConflictReport;
  /** Saved events around the calendar; null when they couldn't be read. */
  events: readonly PlannerEvent[] | null;
  calendar: {
    monday: string;
    today: string;
    days: readonly CalendarEntry[][];
    weeks: readonly CalendarWeekData[];
  };
  view: CalendarView;
  todayAgenda: { agenda: TodayAgenda; asOf: number };
};

/**
 * The student's real calendar (SCRUM-303 follow-up): the semesters they
 * added from the planner, each only between its first and last day of
 * classes, their own items and the events they're going to. Items are added
 * from the week; planning happens in the planner.
 */
export function MyCalendar({ plan, terms, report, events, calendar, view, todayAgenda }: MyCalendarProps) {
  const conflicting = new Set(
    report.conflicts.flatMap((conflict) =>
      conflict.sides.map((side) => (side.kind === "meeting" ? side.meeting_id : side.kind === "item" ? side.item_id : side.event_id)),
    ),
  );
  const courses = [...new Set(plan.courses.map((course) => course.code))].sort().map((code) => ({ code }));
  const thisWeek = mondayOf(calendar.today);
  const thisWeekLabel = calendar.weeks.find((week) => week.monday === thisWeek)?.classWeek ?? "";

  return (
    <PlanPageProvider items={plan.items} courses={courses} dateRange={CALENDAR_ITEM_DATES}>
      <div className="mx-auto grid w-full max-w-[96rem] gap-6 lg:grid-cols-[minmax(18rem,22rem)_minmax(0,1fr)] lg:items-start">
        <aside aria-label="Semesters and events" className="flex min-w-0 flex-col gap-4">
          <header className="flex flex-col gap-3">
            <PlannerTabs current="calendar" />
            <h1 className="text-2xl font-bold text-[var(--ink)]">Your calendar</h1>
            <TimeZoneNote />
          </header>

          <section aria-labelledby="calendar-terms-heading" className={PANEL}>
            <h2 id="calendar-terms-heading" className={PANEL_HEADING}>
              Semesters
            </h2>
            {terms.length === 0 ? (
              <p className="text-sm text-[var(--ink-soft)]">
                None yet.{" "}
                <Link href="/planner" className="font-medium text-[var(--maroon)] underline">
                  Plan a semester
                </Link>{" "}
                and add it here.
              </p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {terms.map((term) => (
                  <li key={term.term} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg bg-[var(--maroon-50)] px-2.5 py-1.5 text-sm">
                    <span className="min-w-0">
                      <span className="font-semibold text-[var(--ink)]">{term.term}</span>
                      <span className="block text-xs text-[var(--ink-soft)]">
                        {term.courses.length} {term.courses.length === 1 ? "course" : "courses"} ·{" "}
                        <time dateTime={term.starts_on}>{formatTermDate(term.starts_on)}</time> –{" "}
                        <time dateTime={term.ends_on}>{formatTermDate(term.ends_on)}</time>
                      </span>
                    </span>
                    {term.plan_id ? (
                      <Link href={`/planner/${term.plan_id}`} className={`inline-flex ${TARGET} items-center text-sm font-medium text-[var(--maroon)] hover:underline ${FOCUS}`}>
                        Edit plan<span className="sr-only"> for {term.term}</span>
                      </Link>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <EventsSection events={events} conflicting={conflicting} />
        </aside>

        <div className="flex min-w-0 flex-col gap-4">
          <CalendarWeek
            basePath="/calendar"
            view={view}
            weeks={calendar.weeks}
            monday={calendar.monday}
            thisWeek={thisWeek}
            today={{ date: calendar.today, title: formatTermDate(calendar.today), classWeek: thisWeekLabel }}
            todayAgenda={todayAgenda}
            term={{ starts_on: plan.starts_on, ends_on: plan.ends_on }}
          />
        </div>
      </div>
    </PlanPageProvider>
  );
}
