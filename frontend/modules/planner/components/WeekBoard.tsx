"use client";

import { Plus } from "lucide-react";
import type { MouseEvent } from "react";
import type { CalendarEntry } from "../calendar";
import { formatTermDate } from "../terms";
import { timeFromMinutes, WEEKDAYS } from "../time";
import { CalendarEntryControl, EntryIcons, EntryTime, entryTimes } from "./CalendarEntryControl";
import { usePlanPage } from "./PlanPageContext";
import { CONFLICT_STYLE, entryStyle, FOCUS, ICON_TARGET } from "./styles";

type WeekBoardProps = {
  /** The week's seven dates, Monday first. */
  dates: readonly string[];
  /** Beirut's date today. */
  today: string;
  /** weekEntries: seven days, Monday first. */
  days: readonly CalendarEntry[][];
  /**
   * The planner's typical week: days named, not dated, no Today, and nothing
   * to add (items live on the calendar).
   */
  typical?: boolean;
};

type Block = CalendarEntry & { start: number; end: number; lane: number; lanes: number };

const HOUR_REM = 3;
/** The grid always shows at least 08:00 to 21:00, stretched to fit what's on it. */
const DAY_START = 8 * 60;
const DAY_END = 21 * 60;
const FREE_STRIP = "14px";

/** Side-by-side lanes for blocks that overlap within one day. */
function assignLanes(entries: readonly CalendarEntry[]): Block[] {
  const laneEnds: number[] = [];
  const placed = entries
    .filter((entry) => entry.start_minute !== null && entry.end_minute !== null)
    .map((entry) => {
      const start = entry.start_minute ?? 0;
      return { ...entry, start, end: Math.max(entry.end_minute ?? 0, start + 1) };
    })
    .sort((a, b) => a.start - b.start || a.end - b.end)
    .map((block) => {
      let lane = laneEnds.findIndex((end) => end <= block.start);
      if (lane === -1) lane = laneEnds.length;
      laneEnds[lane] = block.end;
      return { ...block, lane, lanes: 0 };
    });
  return placed.map((block) => ({ ...block, lanes: laneEnds.length }));
}

/** What a row in the phone list or Today shows, in order: times, title, course, marks. */
export function rowText(entry: CalendarEntry): string {
  return [entryTimes(entry), entry.label, entry.detail, entry.tentative ? "Tentative" : "", entry.preview ? "Preview" : "", entry.conflict ? "Overlap" : ""]
    .filter(Boolean)
    .join(" ");
}

/** One entry as a row (phone list and Today): times, title, course and marks, in words and icons. */
export function EntryRow({ entry, typical = false }: { entry: CalendarEntry; typical?: boolean }) {
  return (
    <CalendarEntryControl
      entry={entry}
      typical={typical}
      visible={rowText(entry)}
      className={`flex min-h-11 w-full flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg border-l-[3px] px-2.5 py-1.5 text-left text-sm ${entryStyle(entry)} ${FOCUS}`}
      style={entry.conflict ? CONFLICT_STYLE : undefined}
    >
      {/* Real spaces between the pieces: flex layout ignores them, but the visible text (and axe) reads them. */}
      <EntryIcons entry={entry} /> <EntryTime entry={entry} typical={typical} className="tabular-nums" /> <span className="font-semibold">{entry.label}</span>
      {entry.detail ? <> <span className="opacity-80">{entry.detail}</span></> : null}
      {entry.tentative ? <> <span className="text-xs font-semibold">Tentative</span></> : null}
      {entry.preview ? <> <span className="text-xs font-semibold">Preview</span></> : null}
      {entry.conflict ? <> <span className="text-xs font-semibold">Overlap</span></> : null}
    </CalendarEntryControl>
  );
}

/**
 * A week: a time grid on wider screens, a day-by-day list on phones. On the
 * calendar, a day's + (or an empty square) adds an item there and an item
 * opens for editing; classes link to their course, events to their row. In
 * the planner (`typical`) it is just the week's classes, by weekday.
 */
export function WeekBoard({ dates, today, days, typical = false }: WeekBoardProps) {
  const shownToday = typical ? "" : today;
  return (
    <>
      <WeekGrid dates={dates} today={shownToday} days={days} typical={typical} />
      <WeekList dates={dates} today={shownToday} days={days} typical={typical} />
    </>
  );
}

function AddButton({ date, className = "" }: { date: string; className?: string }) {
  const page = usePlanPage();
  if (!page?.usable(date)) return null;
  return (
    <button
      type="button"
      onClick={() => page.openAdd(date, null)}
      aria-label={`Add an item on ${formatTermDate(date)}`}
      className={`${ICON_TARGET} rounded-md text-[var(--maroon)] hover:bg-[var(--maroon-50)] ${FOCUS} ${className}`}
    >
      <Plus aria-hidden="true" className="h-4 w-4" />
    </button>
  );
}

function WeekGrid({ dates, today, days, typical }: WeekBoardProps) {
  const page = usePlanPage();
  const usable = (date: string) => page?.usable(date) ?? false;
  const blocks = days.map(assignLanes);
  const timed = blocks.flat();
  const first = Math.min(DAY_START, ...timed.map((block) => Math.floor(block.start / 60) * 60));
  const last = Math.max(DAY_END, ...timed.map((block) => Math.ceil(block.end / 60) * 60));
  const hours = Array.from({ length: (last - first) / 60 }, (_, index) => first + index * 60);
  const height = `${hours.length * HOUR_REM}rem`;
  const percent = (minute: number) => `${((minute - first) / (last - first)) * 100}%`;
  const allDay = days.map((entries) => entries.filter((entry) => entry.start_minute === null));

  /** The half hour under the pointer within an hour's square. */
  const clickHour = (event: MouseEvent<HTMLButtonElement>, date: string, hour: number) => {
    const box = event.currentTarget.getBoundingClientRect();
    page?.openAdd(date, hour + (event.clientY - box.top >= box.height / 2 ? 30 : 0));
  };

  return (
    <div className="hidden overflow-x-auto rounded-2xl border border-[var(--border)] bg-white shadow-[var(--shadow-sm)] sm:block">
      <div className="grid min-w-[640px] grid-cols-[3.25rem_repeat(7,minmax(0,1fr))] text-xs text-[var(--ink)]">
        <div className="border-b border-[var(--border)]" />
        {dates.map((date, index) => {
          const isToday = date === today;
          return (
            <div
              key={date}
              aria-current={isToday ? "date" : undefined}
              className={`flex items-center justify-between gap-1 border-b border-l border-[var(--border)] py-0.5 pl-1.5 ${isToday ? "bg-[var(--maroon-50)]" : ""}`}
            >
              {typical ? (
                <span className="py-1 text-sm font-semibold text-[var(--ink)]">{WEEKDAYS[index].short}</span>
              ) : (
                <time dateTime={date} className="flex min-w-0 flex-col leading-tight">
                  <span className={`font-semibold ${isToday ? "text-[var(--maroon)]" : "text-[var(--ink-soft)]"}`}>
                    {WEEKDAYS[index].short} <span className={`text-sm font-bold ${isToday ? "text-[var(--maroon)]" : "text-[var(--ink)]"}`}>{Number(date.slice(8))}</span>
                  </span>
                  {isToday ? <span className="text-[10px] font-bold uppercase tracking-wide text-[var(--maroon)]">Today</span> : null}
                </time>
              )}
              <AddButton date={date} className="shrink-0" />
            </div>
          );
        })}

        <div className="border-b border-[var(--border)] pr-1.5 pt-1.5 text-right text-[10px] text-[var(--ink-soft)]">all day</div>
        {allDay.map((entries, index) => {
          const date = dates[index];
          return (
            <div key={date} className="relative flex min-h-8 flex-col gap-0.5 border-b border-l border-[var(--border)] p-0.5">
              {usable(date) ? (
                <button
                  type="button"
                  tabIndex={-1}
                  aria-hidden="true"
                  data-slot={`${date}T`}
                  onClick={() => page?.openAdd(date, null)}
                  className="absolute inset-0 cursor-cell hover:bg-[var(--maroon-50)]"
                />
              ) : null}
              {entries.map((entry) => (
                <CalendarEntryControl
                  key={entry.key}
                  entry={entry}
                  typical={typical}
                  visible={entry.label}
                  className={`relative flex items-center gap-1 truncate rounded border-l-[3px] px-1.5 py-0.5 text-left font-medium ${entryStyle(entry)} ${FOCUS}`}
                >
                  <EntryIcons entry={entry} className="h-3 w-3 shrink-0" />
                  <span className="truncate">{entry.label}</span>
                </CalendarEntryControl>
              ))}
            </div>
          );
        })}

        <div className="relative" style={{ height }}>
          {hours.map((hour) => (
            <span
              key={hour}
              className="absolute right-1.5 -translate-y-1/2 text-[10px] tabular-nums text-[var(--ink-soft)]"
              style={{ top: percent(hour) }}
            >
              {hour === first ? "" : timeFromMinutes(hour)}
            </span>
          ))}
        </div>
        {dates.map((date, index) => (
          <div
            key={date}
            className={`relative border-l border-[var(--border)] ${date === today ? "bg-[var(--maroon-50)]/60" : ""}`}
            style={{ height }}
          >
            {hours.map((hour) => (
              <button
                key={hour}
                type="button"
                tabIndex={-1}
                aria-hidden="true"
                disabled={!usable(date)}
                data-slot={`${date}T${timeFromMinutes(hour)}`}
                onClick={(event) => clickHour(event, date, hour)}
                className="group absolute inset-x-0 flex items-start justify-end border-t border-[var(--border)]/60 p-1 transition-colors duration-150 first:border-t-0 enabled:cursor-cell enabled:hover:bg-[var(--maroon-50)]"
                style={{ top: percent(hour), height: `${HOUR_REM}rem` }}
              >
                {usable(date) ? <Plus className="h-3.5 w-3.5 text-[var(--maroon)] opacity-0 group-hover:opacity-100" /> : null}
              </button>
            ))}
            {blocks[index].map((block) => {
              const short = block.end - block.start < 45;
              return (
                <CalendarEntryControl
                  key={block.key}
                  entry={block}
                  typical={typical}
                  visible={short ? block.label : `${block.label} ${entryTimes(block)}`}
                  className={`absolute z-10 flex flex-col overflow-hidden rounded-lg border-l-[3px] px-1.5 py-0.5 text-left leading-tight shadow-sm hover:z-20 hover:shadow-md focus-visible:z-20 ${entryStyle(block)} ${FOCUS}`}
                  style={{
                    top: percent(block.start),
                    height: `calc(${percent(block.end)} - ${percent(block.start)})`,
                    // A strip on the right stays free, so any time can be clicked.
                    left: `calc((100% - ${FREE_STRIP}) * ${block.lane / block.lanes} + 2px)`,
                    width: `calc((100% - ${FREE_STRIP}) / ${block.lanes} - 4px)`,
                    ...(block.conflict ? CONFLICT_STYLE : {}),
                  }}
                >
                  <span className="flex items-center gap-1 truncate font-semibold">
                    <EntryIcons entry={block} className="h-3 w-3 shrink-0" />
                    <span className="truncate">{block.label}</span>
                  </span>{" "}
                  {short ? null : <EntryTime entry={block} typical={typical} className="truncate text-[10px] tabular-nums opacity-80" />}
                </CalendarEntryControl>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function WeekList({ dates, today, days, typical }: WeekBoardProps) {
  return (
    <ol aria-label={typical ? "Classes by weekday" : "Your week"} className="flex flex-col gap-3 sm:hidden">
      {dates.map((date, index) => {
        const isToday = date === today;
        return (
          <li
            key={date}
            aria-current={isToday ? "date" : undefined}
            className={`flex flex-col gap-1.5 rounded-2xl border bg-white p-3 shadow-[var(--shadow-sm)] ${isToday ? "border-[var(--maroon)]" : "border-[var(--border)]"}`}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className={`text-sm font-semibold ${isToday ? "text-[var(--maroon)]" : "text-[var(--ink)]"}`}>
                {typical ? WEEKDAYS[index].long : <time dateTime={date}>{formatTermDate(date)}</time>}
                {isToday ? <span className="ml-2 rounded-full bg-[var(--maroon)] px-2 py-0.5 text-xs text-white">Today</span> : null}
              </h3>
              <AddButton date={date} />
            </div>
            {days[index].length ? (
              <ul className="flex flex-col gap-1">
                {days[index].map((entry) => (
                  <li key={entry.key}>
                    <EntryRow entry={entry} typical={typical} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-[var(--ink-soft)]">{typical ? "No classes." : "Nothing planned."}</p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
