import { ChevronDown, ChevronUp, CircleDashed, GraduationCap, Plus, Search } from "lucide-react";
import Link from "next/link";
import { addCourse, deletePlan, moveCourse, updateSectionTimes } from "../actions";
import { classWeekLabel, itemWindow, mondayOf, type CalendarEntry, type CalendarView, type CalendarWeekData } from "../calendar";
import type { ConflictReport } from "../conflicts";
import { invalidMeetingHelp } from "../conflict-text";
import { courseCreditLabel, creditLabel, creditSummary, unknownCreditsLabel } from "../credits";
import type { PlanSectionState, SectionPicker as SectionPickerData } from "../queries";
import { importedOn, sectionCountLabel, sectionNoticeText, type SectionNotice } from "../sections";
import { AUB_CALENDAR_SOURCE, formatTermDate, resisSemesterName } from "../terms";
import { timeFromMinutes, weekdayLabel } from "../time";
import type { TodayAgenda } from "../today";
import type { CourseSearchResult, ImportedSemester, Meeting, PlanDetails, PlannedCourse, PlannerEvent, SectionChange } from "../types";
import { CalendarWeek } from "./CalendarWeek";
import { ConflictPanel, type SectionFix } from "./ConflictPanel";
import { EventsSection } from "./EventsSection";
import { SectionHighlightButton, ViewOnCalendarLink } from "./HighlightControls";
import { PlannerButton } from "./PlannerButton";
import { PlanPageProvider } from "./PlanPageContext";
import { RemoveCourseConfirm } from "./RemoveCourseConfirm";
import { ScheduleLink } from "./ScheduleLink";
import { SectionPicker } from "./SectionPicker";
import { FOCUS, PANEL, PANEL_HEADING, PRIMARY_ACTION, SMALL_ACTION, TARGET } from "./styles";
import { TimeZoneNote } from "./TimeZoneNote";

type PlanViewProps = {
  plan: PlanDetails;
  /** The conflict engine's report on the saved plan and going events. */
  report: ConflictReport;
  /** The catalogue search text from ?q=. */
  query: string;
  /** Search results; null when the search failed. */
  results: readonly CourseSearchResult[] | null;
  /** Saved events near the term; null when they couldn't be read. */
  events: readonly PlannerEvent[] | null;
  /** The week the calendar shows first, and every week it can show. */
  calendar: {
    monday: string;
    range: { first: string; last: string };
    today: string;
    days: readonly CalendarEntry[][];
    weeks: readonly CalendarWeekData[];
  };
  /** Week (the default) or Today, from ?view=. */
  view?: CalendarView;
  /** The Today view's agenda, as of a Beirut minute. */
  todayAgenda: { agenda: TodayAgenda; asOf: number };
  /** Imported semesters, section changes and offered courses (SCRUM-243). */
  sectionState?: PlanSectionState;
  /** The open section picker, from ?sections=. */
  picker?: SectionPickerData | null;
  /** What was just done to a course's sections, from ?done=<plan course>&what=. */
  done?: { planCourseId: string; what: SectionNotice } | null;
};

const NO_SECTION_STATE: PlanSectionState = { semesters: [], changes: [], offered: new Map() };

/** What the course cards mark on each meeting. */
type Notes = {
  conflicting: ReadonlySet<string>;
  problems: ReadonlyMap<string, string>;
};

const pickerHref = (planId: string, planCourseId: string) => `/planner/${planId}?sections=${planCourseId}#course-${planCourseId}`;

/**
 * One plan on one screen: the plan's courses and events in a sidebar, and
 * its calendar beside them. Items are added from the calendar.
 */
export function PlanView({
  plan,
  report,
  query,
  results,
  events,
  calendar,
  view = "week",
  todayAgenda,
  sectionState = NO_SECTION_STATE,
  picker = null,
  done = null,
}: PlanViewProps) {
  const credits = creditSummary(plan.courses);
  const unknownCredits = unknownCreditsLabel(credits);
  const count = plan.courses.length;
  const meetings = new Map(plan.courses.flatMap((planned) => planned.meetings.map((meeting) => [meeting.id, meeting] as const)));
  const notes: Notes = {
    conflicting: new Set(
      report.conflicts.flatMap((conflict) =>
        conflict.sides.map((side) => (side.kind === "meeting" ? side.meeting_id : side.kind === "item" ? side.item_id : side.event_id)),
      ),
    ),
    problems: new Map(
      report.invalid.flatMap((invalid) =>
        invalid.kind === "meeting" ? [[invalid.meeting_id, invalidMeetingHelp(invalid, meetings.get(invalid.meeting_id), plan)] as const] : [],
      ),
    ),
  };
  const courseOptions = plan.courses.map((planned) => ({ planCourseId: planned.plan_course_id, code: planned.code }));
  // How each course's section can be changed from the conflict list.
  const sectionFixes = new Map<string, SectionFix>();
  if (plan.semester) {
    for (const planned of plan.courses) {
      const href = pickerHref(plan.id, planned.plan_course_id);
      if ((planned.sections ?? []).length > 0) sectionFixes.set(planned.plan_course_id, { href, label: "Change section" });
      else if (sectionState.offered.get(planned.course_id) != null) sectionFixes.set(planned.plan_course_id, { href, label: "Choose a section" });
    }
  }

  return (
    <PlanPageProvider planId={plan.id} items={plan.items} courses={courseOptions} dateRange={itemWindow(plan)}>
      <div className="mx-auto grid w-full max-w-[96rem] gap-6 lg:grid-cols-[minmax(18rem,22rem)_minmax(0,1fr)] lg:items-start">
        <aside aria-label="Courses and events" className="flex min-w-0 flex-col gap-4">
          <header className="flex flex-col gap-1">
            <Link href="/planner" className={`inline-flex ${TARGET} items-center self-start text-sm font-medium text-[var(--maroon)] hover:underline ${FOCUS}`}>
              ← All plans
            </Link>
            <h1 className="text-2xl font-bold text-[var(--ink)]">{plan.term} plan</h1>
            <p className="text-xs text-[var(--ink-soft)]">
              Classes{" "}
              <a href={AUB_CALENDAR_SOURCE} className="underline" target="_blank" rel="noreferrer">
                <time dateTime={plan.starts_on}>{formatTermDate(plan.starts_on)}</time> – <time dateTime={plan.ends_on}>{formatTermDate(plan.ends_on)}</time>
              </a>
            </p>
            <TimeZoneNote />
          </header>

          <ScheduleLink
            planId={plan.id}
            semester={plan.semester ?? null}
            semesters={sectionState.semesters}
            suggestedName={resisSemesterName(plan.term)}
          />

          <section aria-labelledby="courses-heading" className={PANEL}>
            {/* The total stays in view (below the sticky app header) while scrolling the course list on phones. */}
            <div className="sticky top-[3.75rem] z-20 -mx-4 -mt-4 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-t-xl border-b border-[var(--border)] bg-white px-4 py-3 lg:static lg:mx-0 lg:mt-0 lg:rounded-none lg:border-0 lg:p-0">
              <h2 id="courses-heading" className={PANEL_HEADING}>
                Courses
              </h2>
              <div aria-live="polite" className="text-right text-sm text-[var(--ink)]">
                <p>
                  <strong>{creditLabel(credits.hundredths)}</strong> · {count} {count === 1 ? "course" : "courses"}
                </p>
                {unknownCredits ? <p className="text-xs text-[var(--ink-soft)]">{unknownCredits}</p> : null}
              </div>
            </div>
            <CourseSearch plan={plan} query={query} results={results} />
            {count === 0 ? (
              <div className="flex flex-col gap-1 rounded-lg border border-dashed border-[var(--border)] px-3 py-4 text-sm text-[var(--ink-soft)]">
                <p className="font-semibold text-[var(--ink)]">No courses yet.</p>
                <p>
                  Search the catalogue above to add your first course, for example{" "}
                  <a href="#planner-search" className="font-medium text-[var(--maroon)] underline">
                    CMPS 240
                  </a>
                  .
                </p>
              </div>
            ) : (
              <ol aria-label="Courses in this plan" className="flex flex-col gap-2">
                {plan.courses.map((planned, index) => (
                  <PlannedCourseCard
                    key={planned.plan_course_id}
                    planId={plan.id}
                    planned={planned}
                    first={index === 0}
                    last={index === count - 1}
                    notes={notes}
                    semester={plan.semester ?? null}
                    offered={sectionState.offered.get(planned.course_id) ?? null}
                    changes={sectionState.changes.filter((change) => change.plan_course_id === planned.plan_course_id)}
                    picker={picker?.planned.plan_course_id === planned.plan_course_id ? picker : null}
                    done={done?.planCourseId === planned.plan_course_id ? done.what : null}
                  />
                ))}
              </ol>
            )}
          </section>

          <EventsSection events={events} conflicting={notes.conflicting} />

          <details className="px-1 text-sm">
            <summary className={`inline-flex ${TARGET} cursor-pointer items-center text-[var(--ink-soft)] hover:text-[var(--danger)] ${FOCUS}`}>
              Delete this plan
            </summary>
            <div className="mt-2 flex flex-col gap-2">
              <p className="text-[var(--ink-soft)]">Its courses and items go too; saved events stay. This can&apos;t be undone.</p>
              <PlannerButton action={deletePlan} fields={{ planId: plan.id }} variant="danger" className="self-start">
                Delete {plan.term} plan
              </PlannerButton>
            </div>
          </details>
        </aside>

        <div className="flex min-w-0 flex-col gap-4">
          <ConflictPanel plan={plan} events={events ?? []} report={report} sectionFixes={sectionFixes} />
          <CalendarWeek
            planId={plan.id}
            view={view}
            weeks={calendar.weeks}
            monday={calendar.monday}
            thisWeek={mondayOf(calendar.today)}
            today={{ date: calendar.today, title: formatTermDate(calendar.today), classWeek: classWeekLabel(mondayOf(calendar.today), plan) }}
            todayAgenda={todayAgenda}
          />
        </div>
      </div>
    </PlanPageProvider>
  );
}

function CourseSearch({ plan, query, results }: Pick<PlanViewProps, "plan" | "query" | "results">) {
  const planned = new Set(plan.course_ids);

  return (
    <div className="flex flex-col gap-2">
      <form role="search" action={`/planner/${plan.id}`} method="get" className="flex gap-2">
        <label htmlFor="planner-search" className="sr-only">
          Search the catalogue
        </label>
        <input
          id="planner-search"
          name="q"
          type="search"
          defaultValue={query}
          placeholder="Add a course, e.g. CMPS 240"
          className={`${TARGET} min-w-0 flex-1 rounded-md border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-soft)] focus:border-[var(--maroon)] focus:outline-none focus:ring-2 focus:ring-[var(--maroon-200)]`}
        />
        <button
          type="submit"
          aria-label="Search"
          className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-[var(--maroon)] text-white hover:bg-[var(--maroon-dark)] ${FOCUS}`}
        >
          <Search aria-hidden="true" className="h-4 w-4" />
        </button>
      </form>

      {query && results === null ? (
        <p role="alert" className="text-sm text-[var(--danger)]">
          Course search is unavailable right now. Please try again in a moment.
        </p>
      ) : null}

      {query && results?.length === 0 ? (
        <div className="flex flex-col gap-1 text-sm text-[var(--ink-soft)]">
          <p>No courses match &ldquo;{query}&rdquo;.</p>
          <p>
            Check the code, for example CMPS 240, or{" "}
            <Link href="/courses" className="font-medium text-[var(--maroon)] underline">
              browse the course catalogue
            </Link>
            .
          </p>
        </div>
      ) : null}

      {query && results && results.length > 0 ? (
        <ul aria-label={`Courses matching ${query}`} className="flex max-h-80 flex-col gap-1.5 overflow-y-auto">
          {results.map((course) => (
            <li key={course.id} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] px-2.5 py-2">
              <div className="min-w-0">
                <p title={`${course.code} ${course.name}`} className="truncate text-sm font-semibold text-[var(--ink)]">
                  {course.code} <span className="font-normal">{course.name}</span>
                </p>
                <p className="text-xs text-[var(--ink-soft)]">
                  {courseCreditLabel(course.credits)}
                  {plan.semester && course.section_count !== undefined
                    ? course.section_count === null
                      ? ` · Not in ${plan.semester.name}`
                      : ` · ${sectionCountLabel(course.section_count)}`
                    : null}
                </p>
              </div>
              {planned.has(course.id) ? (
                <span className="shrink-0 rounded-full bg-[var(--maroon-50)] px-2 py-1 text-xs font-medium text-[var(--maroon)]">In this plan</span>
              ) : (
                <PlannerButton
                  action={addCourse}
                  fields={{ planId: plan.id, courseId: course.id }}
                  label={`Add ${course.code} to this plan`}
                  successMessage={`Added ${course.code} to your plan.`}
                  variant="primary"
                  className="shrink-0"
                >
                  <Plus aria-hidden="true" className="h-4 w-4" />
                </PlannerButton>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {query ? (
        <Link href={`/planner/${plan.id}`} className={`self-start ${SMALL_ACTION}`}>
          Clear search
        </Link>
      ) : null}
    </div>
  );
}

/** One meeting line, marked when it overlaps or needs fixing. Its id is what the conflict list links to. */
function MeetingLine({ meeting, notes }: { meeting: Meeting; notes: Notes }) {
  const conflict = notes.conflicting.has(meeting.id);
  const problem = notes.problems.get(meeting.id);
  const start = timeFromMinutes(meeting.start_minute);
  const end = timeFromMinutes(meeting.end_minute);
  return (
    <li id={`meeting-${meeting.id}`} className={`scroll-mt-24 ${conflict || problem ? "font-semibold text-[var(--danger)]" : ""}`}>
      {weekdayLabel(meeting.weekday)} <time dateTime={start}>{start}</time>–<time dateTime={end === "24:00" ? "23:59" : end}>{end}</time>
      {conflict ? <span> · overlaps</span> : null}
      {problem ? <span className="block font-normal">{problem}</span> : null}
    </li>
  );
}

/** Where a card's times come from, in words and an icon. */
function TimesSource({ tentative }: { tentative: boolean }) {
  const Icon = tentative ? CircleDashed : GraduationCap;
  return (
    <p className="flex items-center gap-1 text-xs text-[var(--ink-soft)]">
      <Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
      {tentative ? "Tentative, entered by you" : "From AUB's schedule (Resis)"}
    </p>
  );
}

function PlannedCourseCard({
  planId,
  planned,
  first,
  last,
  notes,
  semester,
  offered,
  changes,
  picker,
  done,
}: {
  planId: string;
  planned: PlannedCourse;
  first: boolean;
  last: boolean;
  notes: Notes;
  /** The imported semester the plan is linked to, or null. */
  semester: ImportedSemester | null;
  /** Its sections in the linked semester, or null when not offered. */
  offered: number | null;
  /** Its chosen sections that a newer snapshot changed or dropped. */
  changes: readonly SectionChange[];
  picker: SectionPickerData | null;
  /** What was just done to its sections, if anything. */
  done: SectionNotice | null;
}) {
  const headingId = `planned-${planned.plan_course_id}`;
  const fields = { planId, planCourseId: planned.plan_course_id };
  const sections = planned.sections ?? [];
  const href = pickerHref(planId, planned.plan_course_id);
  // Times typed before sections replaced typing: still shown and checked, as tentative.
  const typed = planned.meetings.filter((meeting) => meeting.source !== "resis");

  return (
    <li>
      <article
        id={`course-${planned.plan_course_id}`}
        aria-labelledby={headingId}
        className="flex scroll-mt-24 flex-col gap-2 rounded-xl border border-[var(--border)] border-l-[3px] border-l-[var(--maroon)] bg-white p-2.5 transition-shadow duration-200 hover:shadow-[var(--shadow-sm)]"
      >
        <div className="flex items-start gap-1">
          <div className="min-w-0 flex-1">
            <h3 id={headingId} className="text-sm font-semibold text-[var(--ink)]">
              {planned.code} <span className="font-normal">{planned.name}</span>
            </h3>
            <p className="text-xs text-[var(--ink-soft)]">{courseCreditLabel(planned.credits)}</p>
            {planned.meetings.length > 0 ? (
              <ViewOnCalendarLink
                href={`/planner/${planId}#calendar`}
                code={planned.code}
                highlight={{
                  key: `course:${planned.plan_course_id}:all`,
                  label: planned.code,
                  groups: [`course:${planned.plan_course_id}`, ...sections.map((section) => `section:${section.crn}`)],
                }}
                className={`inline-flex ${TARGET} items-center text-xs font-semibold text-[var(--maroon)] underline ${FOCUS}`}
              />
            ) : null}
          </div>
          <div className="flex shrink-0 items-start">
            {first ? null : (
              <PlannerButton action={moveCourse} fields={{ ...fields, direction: "up" }} label={`Move ${planned.code} up`} successMessage={`Moved ${planned.code} up.`} variant="icon">
                <ChevronUp aria-hidden="true" className="h-4 w-4" />
              </PlannerButton>
            )}
            {last ? null : (
              <PlannerButton action={moveCourse} fields={{ ...fields, direction: "down" }} label={`Move ${planned.code} down`} successMessage={`Moved ${planned.code} down.`} variant="icon">
                <ChevronDown aria-hidden="true" className="h-4 w-4" />
              </PlannerButton>
            )}
            <RemoveCourseConfirm planId={planId} planCourseId={planned.plan_course_id} code={planned.code} variant="icon" />
          </div>
        </div>

        {done && sections.length > 0 ? (
          <p role="status" className="text-xs font-semibold text-[var(--success)]">
            {sectionNoticeText(done, sections)}
          </p>
        ) : null}

        {changes.map((change) => (
          <SectionChangeNotice key={change.crn} planId={planId} planned={planned} change={change} pickerHref={href} />
        ))}

        {sections.length > 0 ? (
          <div className="flex flex-col gap-1">
            <TimesSource tentative={false} />
            <ul className="flex flex-col gap-1">
              {sections.map((section) => {
                const meetings = planned.meetings.filter((meeting) => meeting.crn === section.crn);
                return (
                  <li key={section.crn} className="rounded-lg bg-[var(--maroon-50)] px-2.5 py-1 text-xs text-[var(--ink)]">
                    <SectionHighlightButton
                      highlight={{ key: `section:${section.crn}`, label: `${planned.code}, CRN ${section.crn}`, groups: [`section:${section.crn}`] }}
                    >
                      Section {section.section} · CRN {section.crn}
                    </SectionHighlightButton>
                    {meetings.length === 0 ? (
                      <p className="text-[var(--ink-soft)]">Times to be announced</p>
                    ) : (
                      <ul>
                        {meetings.map((meeting) => (
                          <MeetingLine key={meeting.id} meeting={meeting} notes={notes} />
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        {typed.length > 0 && sections.length === 0 ? (
          <div className="flex flex-col gap-1">
            <TimesSource tentative />
            <div className="rounded-lg border border-dashed border-[var(--maroon)] bg-white px-2.5 py-1 text-xs text-[var(--ink)]">
              <SectionHighlightButton
                highlight={{ key: `course:${planned.plan_course_id}`, label: `${planned.code} (tentative times)`, groups: [`course:${planned.plan_course_id}`] }}
              >
                Typed times
              </SectionHighlightButton>
              <ul>
                {typed.map((meeting) => (
                  <MeetingLine key={meeting.id} meeting={meeting} notes={notes} />
                ))}
              </ul>
            </div>
          </div>
        ) : null}

        {picker ? null : sections.length > 0 ? (
          semester ? (
            <Link href={href} className={`self-start ${SMALL_ACTION}`}>
              Change section<span className="sr-only"> of {planned.code}</span>
            </Link>
          ) : null
        ) : semester && offered !== null ? (
          <div className="flex flex-col gap-1">
            {typed.length === 0 ? <p className="text-xs text-[var(--ink-soft)]">No times yet: choose a section.</p> : null}
            <Link href={href} className={`self-start ${PRIMARY_ACTION}`}>
              Choose a section ({sectionCountLabel(offered)})<span className="sr-only"> of {planned.code}</span>
            </Link>
          </div>
        ) : typed.length === 0 ? (
          <p className="text-xs text-[var(--ink-soft)]">
            {semester
              ? `No times yet: not in AUB's ${semester.name} schedule. Keep it as a placeholder or remove it.`
              : "No times yet: link AUB's schedule above, then choose a section."}
          </p>
        ) : null}

        {picker ? (
          <SectionPicker
            planId={planId}
            planned={picker.planned}
            semester={picker.semester}
            options={picker.options}
            chosen={picker.chosen}
            typedMeetings={picker.typedMeetings}
          />
        ) : null}
      </article>
    </li>
  );
}

/** What changed for a chosen section in AUB's newer schedule, and how to deal with it. */
function SectionChangeNotice({
  planId,
  planned,
  change,
  pickerHref: href,
}: {
  planId: string;
  planned: PlannedCourse;
  change: SectionChange;
  pickerHref: string;
}) {
  const crns = (planned.sections ?? []).map((section) => section.crn).join(",");

  return (
    <div role="note" className="flex flex-col gap-2 rounded-md border border-[var(--danger)] bg-white px-2.5 py-2 text-xs text-[var(--ink)]">
      {change.status === "changed" ? (
        <>
          <p>
            Section {change.section}&apos;s times changed in AUB&apos;s schedule (imported {importedOn(change.imported_at)}).
          </p>
          <PlannerButton
            action={updateSectionTimes}
            fields={{ planId, planCourseId: planned.plan_course_id, crns }}
            label={`Update times of ${planned.code} from AUB's schedule`}
            variant="primary"
            className="self-start"
          >
            Update times
          </PlannerButton>
        </>
      ) : (
        <>
          <p>Section {change.section} (CRN {change.crn}) is no longer in AUB&apos;s schedule.</p>
          <Link href={href} className={`self-start ${PRIMARY_ACTION}`}>
            Choose another section<span className="sr-only"> of {planned.code}</span>
          </Link>
        </>
      )}
    </div>
  );
}
