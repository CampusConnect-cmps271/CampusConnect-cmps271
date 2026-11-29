"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import type { CalendarView, CalendarWeekData } from "../calendar";
import type { TodayAgenda } from "../today";
import { usePlanPage } from "./PlanPageContext";
import motion from "./planner.module.css";
import { CONFLICT_ICON, CONFLICT_STYLE, FOCUS, KIND_ICON, KIND_STYLE, SMALL_ACTION, TARGET, TENTATIVE_ICON, TENTATIVE_STYLE } from "./styles";
import { TodayList } from "./TodayList";
import { WeekBoard } from "./WeekBoard";

type CalendarWeekProps = {
  planId: string;
  /** Week (the default) or Today, as the page was asked for. */
  view: CalendarView;
  /** Every week the calendar can show, in order. */
  weeks: readonly CalendarWeekData[];
  /** The week to show first. */
  monday: string;
  /** This week's Monday, in Beirut. */
  thisWeek: string;
  /** Beirut's date today, "Sun, 29 Nov 2026" and where it falls in the term. */
  today: { date: string; title: string; classWeek: string };
  /** The Today view's agenda, as of a Beirut minute. */
  todayAgenda: { agenda: TodayAgenda; asOf: number };
};

const NAV = `inline-flex ${TARGET} items-center justify-center gap-1 rounded-full border border-[var(--border)] bg-white px-3.5 text-sm font-medium text-[var(--ink)] transition-colors duration-200 hover:border-[var(--maroon)] hover:text-[var(--maroon)] ${FOCUS}`;
const TAB = `inline-flex ${TARGET} items-center rounded-full px-4 text-sm font-semibold transition-colors duration-200 ${FOCUS}`;

/** A plain click: anything with a modifier key opens the link as usual (new tab, and so on). */
const plainClick = (event: MouseEvent) => !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0);

/** The key: every kind and status in words and an icon, not colour alone. */
function CalendarLegend() {
  const swatch = "inline-flex h-5 w-6 shrink-0 items-center justify-center rounded-md border-l-[3px]";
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
        <span className="hidden sm:inline"> Select + or an empty square to add an item; select a section to highlight it.</span>
      </p>
    </div>
  );
}

/**
 * The plan's calendar: Week or Today, its title and navigation, the key, and
 * the entries. Every week is already here, so moving between weeks and views
 * happens at once, without reloading or jumping, and the address keeps
 * ?week= or ?view=today. Without JavaScript the links load those addresses.
 */
export function CalendarWeek({ planId, view: initialView, weeks, monday: initialMonday, thisWeek, today, todayAgenda }: CalendarWeekProps) {
  const page = usePlanPage();
  const highlight = page?.highlight ?? null;
  const [view, setView] = useState<CalendarView>(initialView);
  const [monday, setMonday] = useState(initialMonday);
  const index = Math.max(0, weeks.findIndex((data) => data.monday === monday));
  const week = weeks[index];
  const previous = weeks[index - 1];
  const next = weeks[index + 1];
  const thisWeekShown = weeks.some((data) => data.monday === thisWeek);
  const hrefFor = (target: string) => `/planner/${planId}?week=${target}`;

  const lit = (data: CalendarWeekData) => highlight !== null && data.days.some((day) => day.some((entry) => entry.group && highlight.groups.includes(entry.group)));

  // Set when the student moves the calendar (or a highlight does), so the address follows;
  // never on load, which would drop ?done= and rewrite a link the student opened.
  const addressStale = useRef(false);
  // Fade the calendar in only after it changes in place; a page load just appears.
  const [moved, setMoved] = useState(false);

  // A new highlight moves the week to the nearest one that shows it (on a tie, the later one).
  useEffect(() => {
    if (!highlight || !week || lit(week)) return;
    const nearest = weeks
      .map((data, position) => (lit(data) ? position : -1))
      .filter((position) => position >= 0)
      .sort((a, b) => Math.abs(a - index) - Math.abs(b - index) || b - a)[0];
    if (nearest === undefined) return;
    addressStale.current = true;
    // Following a highlight chosen elsewhere on the page.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMoved(true);
    setMonday(weeks[nearest].monday);
    setView("week");
    // Only a new highlight moves the week; moving weeks by hand afterwards is the student's choice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlight]);

  // Keep the address bar in step; Next folds replaceState into its router, so nothing reloads.
  useEffect(() => {
    if (!addressStale.current) return;
    addressStale.current = false;
    const params = new URLSearchParams(window.location.search);
    for (const key of ["week", "view", "done", "what"]) params.delete(key);
    if (view === "today") params.set("view", "today");
    else params.set("week", monday);
    window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
  }, [view, monday]);

  // Bring a highlighted time into view when it isn't (on phones the calendar is below the courses).
  useEffect(() => {
    if (!highlight) return;
    const target = [...document.querySelectorAll<HTMLElement>('#calendar [data-highlighted="true"]')].find((element) => element.offsetParent !== null);
    if (!target) return;
    const box = target.getBoundingClientRect();
    if (box.top >= 0 && box.bottom <= window.innerHeight) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
  }, [highlight, monday]);

  const goWeek = (target: string) => (event: MouseEvent) => {
    if (!plainClick(event)) return;
    event.preventDefault();
    addressStale.current = true;
    setMoved(true);
    setView("week");
    setMonday(target);
  };
  const goToday = (event: MouseEvent) => {
    if (!plainClick(event)) return;
    event.preventDefault();
    addressStale.current = true;
    setMoved(true);
    setView("today");
  };

  const shownTimes = highlight && week ? week.days.flat().filter((entry) => entry.group && highlight.groups.includes(entry.group)).length : 0;
  const tabClass = (active: boolean) => `${TAB} ${active ? "bg-[var(--maroon)] text-white" : "text-[var(--ink)] hover:text-[var(--maroon)]"}`;

  return (
    <section id="calendar" aria-labelledby="calendar-heading" className="flex scroll-mt-24 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 id="calendar-heading" className="text-xl font-bold text-[var(--ink)]">
            {view === "today" ? (
              <>
                Today, <time dateTime={today.date}>{today.title}</time>
              </>
            ) : (
              <time dateTime={week.monday}>{week.title}</time>
            )}
          </h2>
          <p className="text-sm text-[var(--ink-soft)]">{view === "today" ? today.classWeek : week.classWeek}</p>
        </div>
        <nav aria-label="Calendar view" className="flex gap-1 rounded-full border border-[var(--border)] bg-white p-1 shadow-[var(--shadow-sm)]">
          <a
            href={hrefFor(view === "week" ? monday : thisWeekShown ? thisWeek : monday)}
            onClick={goWeek(view === "week" ? monday : thisWeekShown ? thisWeek : monday)}
            aria-current={view === "week" ? "page" : undefined}
            className={tabClass(view === "week")}
          >
            Week
          </a>
          <a href={`/planner/${planId}?view=today`} onClick={goToday} aria-current={view === "today" ? "page" : undefined} className={tabClass(view === "today")}>
            Today
          </a>
        </nav>
      </div>

      {view === "week" ? (
        <nav aria-label="Calendar weeks" className="flex flex-wrap items-center gap-1.5">
          {previous ? (
            <a href={hrefFor(previous.monday)} onClick={goWeek(previous.monday)} className={NAV}>
              <ChevronLeft aria-hidden="true" className="h-4 w-4" />
              Previous<span className="sr-only"> week, {previous.title}</span>
            </a>
          ) : null}
          {thisWeekShown ? (
            <a
              href={hrefFor(thisWeek)}
              onClick={goWeek(thisWeek)}
              aria-current={thisWeek === monday ? "page" : undefined}
              className={`${NAV} aria-[current=page]:border-[var(--maroon)] aria-[current=page]:text-[var(--maroon)]`}
            >
              This week
            </a>
          ) : null}
          {next ? (
            <a href={hrefFor(next.monday)} onClick={goWeek(next.monday)} className={NAV}>
              Next<span className="sr-only"> week, {next.title}</span>
              <ChevronRight aria-hidden="true" className="h-4 w-4" />
            </a>
          ) : null}
        </nav>
      ) : null}

      <CalendarLegend />

      {/* What is highlighted, said once each time it changes. */}
      <div aria-live="polite">
        {highlight ? (
          <div className={`flex flex-wrap items-center gap-2 rounded-xl border border-[var(--maroon-200)] bg-[var(--maroon-50)] py-1 pr-1 pl-3 text-sm text-[var(--ink)] ${motion.popIn}`}>
            <p className="min-w-0 flex-1">
              Highlighting <strong>{highlight.label}</strong>
              {view === "week" ? `: ${shownTimes} ${shownTimes === 1 ? "time" : "times"} this week.` : "."}
            </p>
            <button type="button" onClick={() => page?.clearHighlight()} className={`${SMALL_ACTION} border-transparent bg-transparent`}>
              <X aria-hidden="true" className="h-4 w-4" />
              Show all
            </button>
          </div>
        ) : null}
      </div>

      {view === "today" ? (
        <div key="today" className={moved ? motion.fadeIn : undefined}>
          <TodayList today={today.date} agenda={todayAgenda.agenda} asOf={todayAgenda.asOf} termNote={today.classWeek.startsWith("Week") ? null : today.classWeek} />
        </div>
      ) : (
        <div key={week.monday} className={moved ? motion.fadeIn : undefined}>
          <WeekBoard dates={week.days.map((_, offset) => addDaysUtc(week.monday, offset))} today={today.date} days={week.days} />
        </div>
      )}
    </section>
  );
}

/** YYYY-MM-DD plus some days, as UTC calendar days (no time zone involved). */
function addDaysUtc(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}
