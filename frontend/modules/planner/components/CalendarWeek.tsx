import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import {
  addDays,
  classWeekLabel,
  formatWeekRange,
  mondayOf,
  weekDates,
  type CalendarEntry,
  type CalendarView,
} from "../calendar";
import { formatTermDate } from "../terms";
import type { TodayAgenda } from "../today";
import type { PlanDetails } from "../types";
import { CONFLICT_ICON, CONFLICT_STYLE, FOCUS, KIND_ICON, KIND_STYLE, TARGET, TENTATIVE_ICON, TENTATIVE_STYLE } from "./styles";
import { TodayList } from "./TodayList";
import { WeekBoard } from "./WeekBoard";

type CalendarWeekProps = {
  plan: PlanDetails;
  view: CalendarView;
  /** The week's Monday. */
  monday: string;
  /** The first and last Mondays the calendar can show. */
  range: { first: string; last: string };
  /** Beirut's date today. */
  today: string;
  /** weekEntries: seven days, Monday first. */
  days: readonly CalendarEntry[][];
  /** The Today view's agenda and the Beirut minute it is as of; only for view=today. */
  todayAgenda?: { agenda: TodayAgenda; asOf: number } | null;
};

const NAV = `inline-flex ${TARGET} items-center justify-center gap-1 rounded-md border border-[var(--border)] bg-white px-3 text-sm font-medium text-[var(--ink)] hover:border-[var(--maroon)] hover:text-[var(--maroon)] ${FOCUS}`;
const TAB = `inline-flex ${TARGET} items-center px-4 text-sm font-semibold ${FOCUS}`;

/** The key: every kind and status in words and an icon, not colour alone. */
function CalendarLegend() {
  const swatch = "inline-flex h-5 w-6 shrink-0 items-center justify-center rounded-sm border-l-[3px]";
  const ClassIcon = KIND_ICON.class;
  const ItemIcon = KIND_ICON.item;
  const EventIcon = KIND_ICON.event;
  return (
    <div className="flex flex-col gap-1 text-xs text-[var(--ink-soft)]">
      <ul aria-label="Key" className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className={`${swatch} ${KIND_STYLE.class}`}>
            <ClassIcon className="h-3 w-3" />
          </span>
          Class: from AUB&apos;s schedule (Resis)
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className={`${swatch} ${TENTATIVE_STYLE}`}>
            <TENTATIVE_ICON className="h-3 w-3" />
          </span>
          Tentative, entered by you
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className={`${swatch} ${KIND_STYLE.item}`}>
            <ItemIcon className="h-3 w-3" />
          </span>
          Your item
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className={`${swatch} ${KIND_STYLE.event}`}>
            <EventIcon className="h-3 w-3" />
          </span>
          Event you&apos;re going to
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className={`${swatch} border border-[var(--danger)] text-[var(--danger)]`} style={CONFLICT_STYLE}>
            <CONFLICT_ICON className="h-3 w-3" />
          </span>
          Overlap
        </li>
      </ul>
      <p>
        No times yet: choose a section for the course. Saved events join the calendar once you mark them as going.
        <span className="hidden sm:inline"> Select + or an empty square to add an item.</span>
      </p>
    </div>
  );
}

/** The plan's calendar: Week or Today, its title and navigation, the key, and the entries. */
export function CalendarWeek({ plan, view, monday, range, today, days, todayAgenda }: CalendarWeekProps) {
  const thisWeek = mondayOf(today);
  const previous = addDays(monday, -7);
  const next = addDays(monday, 7);
  const href = (week: string) => `/planner/${plan.id}?week=${week}#calendar`;
  const tabClass = (active: boolean) =>
    `${TAB} ${active ? "bg-[var(--maroon)] text-white" : "bg-white text-[var(--ink)] hover:text-[var(--maroon)]"}`;

  return (
    <section id="calendar" aria-labelledby="calendar-heading" className="flex scroll-mt-24 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 id="calendar-heading" className="text-xl font-bold text-[var(--ink)]">
            {view === "today" ? (
              <>
                Today, <time dateTime={today}>{formatTermDate(today)}</time>
              </>
            ) : (
              <time dateTime={monday}>{formatWeekRange(monday)}</time>
            )}
          </h2>
          <p className="text-sm text-[var(--ink-soft)]">{classWeekLabel(view === "today" ? thisWeek : monday, plan)}</p>
        </div>
        <nav aria-label="Calendar view" className="flex overflow-hidden rounded-md border border-[var(--maroon)]">
          <Link href={href(view === "week" ? monday : thisWeek >= range.first && thisWeek <= range.last ? thisWeek : monday)} aria-current={view === "week" ? "page" : undefined} className={tabClass(view === "week")}>
            Week
          </Link>
          <Link href={`/planner/${plan.id}?view=today#calendar`} aria-current={view === "today" ? "page" : undefined} className={tabClass(view === "today")}>
            Today
          </Link>
        </nav>
      </div>

      {view === "week" ? (
        <nav aria-label="Calendar weeks" className="flex flex-wrap items-center gap-1.5">
          {previous >= range.first ? (
            <Link href={href(previous)} className={NAV}>
              <ChevronLeft aria-hidden="true" className="h-4 w-4" />
              Previous<span className="sr-only"> week, {formatWeekRange(previous)}</span>
            </Link>
          ) : null}
          {thisWeek >= range.first && thisWeek <= range.last ? (
            <Link href={href(thisWeek)} aria-current={thisWeek === monday ? "page" : undefined} className={`${NAV} aria-[current=page]:border-[var(--maroon)] aria-[current=page]:text-[var(--maroon)]`}>
              This week
            </Link>
          ) : null}
          {next <= range.last ? (
            <Link href={href(next)} className={NAV}>
              Next<span className="sr-only"> week, {formatWeekRange(next)}</span>
              <ChevronRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          ) : null}
        </nav>
      ) : null}

      <CalendarLegend />

      {view === "today" && todayAgenda ? (
        <TodayList
          today={today}
          agenda={todayAgenda.agenda}
          asOf={todayAgenda.asOf}
          termNote={classWeekLabel(thisWeek, plan).startsWith("Week") ? null : classWeekLabel(thisWeek, plan)}
        />
      ) : (
        <WeekBoard dates={weekDates(monday)} today={today} days={days} />
      )}
    </section>
  );
}
