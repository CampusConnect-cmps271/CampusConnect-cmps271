import { CalendarPlus, CircleCheck, CircleHelp, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { unmarkGoing } from "../actions";
import { conflictKey, mondayOf } from "../calendar";
import type { ConflictReport, ConflictSide } from "../conflicts";
import { conflictHeadline, invalidItemHelp, invalidMeetingHelp, overlapDates, overlapWindow } from "../conflict-text";
import type { PlanDetails, PlannerEvent } from "../types";
import { ConflictWatch } from "./ConflictWatch";
import { EditItemButton } from "./PlanPageContext";
import { PlannerButton } from "./PlannerButton";
import { RemoveCourseConfirm } from "./RemoveCourseConfirm";
import { SMALL_ACTION } from "./styles";

const STYLES = {
  conflicts: { Icon: TriangleAlert, box: "border-[var(--danger)] bg-[var(--danger-50)]", icon: "text-[var(--danger)]" },
  incomplete: { Icon: CircleHelp, box: "border-[var(--warning)] bg-[var(--warning-50)]", icon: "text-[var(--warning)]" },
  clear: { Icon: CircleCheck, box: "border-[var(--success)] bg-[var(--success-50)]", icon: "text-[var(--success)]" },
  empty: { Icon: CalendarPlus, box: "border-[var(--border)] bg-white", icon: "text-[var(--ink-soft)]" },
} as const;

const LINK = "font-semibold text-[var(--maroon)] underline";

/** How a planned course's section can be changed from the conflict list: the picker's link and its words. */
export type SectionFix = { href: string; label: "Change section" | "Choose a section" };

/**
 * The plan's conflict status, from the engine's report on the saved data:
 * classes, the student's own items and the events they are going to. Each
 * overlap offers the fixes that apply to its two sides. An aria-live region,
 * so a new or fixed conflict is announced when the page re-renders.
 */
export function ConflictPanel({
  plan,
  events,
  report,
  sectionFixes = new Map(),
}: {
  plan: PlanDetails;
  events: readonly PlannerEvent[];
  report: ConflictReport;
  /** Per plan course: how to change its section, when its plan is linked to AUB's schedule. */
  sectionFixes?: ReadonlyMap<string, SectionFix>;
}) {
  const { Icon, box, icon } = STYLES[report.status];
  const courses = new Map(plan.courses.map((planned) => [planned.plan_course_id, planned]));
  const meetings = new Map(plan.courses.flatMap((planned) => planned.meetings.map((meeting) => [meeting.id, meeting] as const)));
  const items = new Map(plan.items.map((item) => [item.id, item]));
  const eventTitles = new Map(events.map((event) => [event.id, event.title]));

  const label = (side: ConflictSide) => {
    if (side.kind === "meeting") return { href: `#meeting-${side.meeting_id}`, text: courses.get(side.plan_course_id)?.code ?? "A course" };
    if (side.kind === "item") {
      const item = items.get(side.item_id);
      // Items live on the calendar: link to the week that shows it.
      return { href: item ? `/planner/${plan.id}?week=${mondayOf(item.on_date)}#calendar` : "#calendar", text: item?.title ?? "An item" };
    }
    return { href: `#event-${side.event_id}`, text: eventTitles.get(side.event_id) ?? "An event" };
  };
  const link = (side: ConflictSide, text = label(side).text) => (
    <a href={label(side).href} className={LINK}>
      {text}
    </a>
  );

  /** The fixes for one side of an overlap, each naming what it changes. */
  const fixesFor = (side: ConflictSide, fix: { key: string; names: string }) => {
    const data = { "data-fix": fix.key, "data-fix-names": fix.names };
    if (side.kind === "meeting") {
      const code = courses.get(side.plan_course_id)?.code ?? "this course";
      const section = sectionFixes.get(side.plan_course_id);
      return [
        section ? (
          <li key={`section-${side.plan_course_id}`}>
            <Link href={section.href} className={SMALL_ACTION} {...data}>
              {section.label}
              <span className="sr-only"> of {code}</span>
            </Link>
          </li>
        ) : null,
        <li key={`remove-${side.plan_course_id}`}>
          <RemoveCourseConfirm planId={plan.id} planCourseId={side.plan_course_id} code={code} variant="text" fix={fix} />
        </li>,
      ];
    }
    if (side.kind === "item") {
      const title = items.get(side.item_id)?.title ?? "this item";
      return [
        <li key={`item-${side.item_id}`} {...data}>
          <EditItemButton itemId={side.item_id} className={SMALL_ACTION}>
            Edit times<span className="sr-only"> of {title}</span>
          </EditItemButton>
        </li>,
      ];
    }
    const title = eventTitles.get(side.event_id) ?? "this event";
    return [
      <li key={`event-${side.event_id}`} {...data}>
        <PlannerButton action={unmarkGoing} fields={{ eventId: side.event_id }} successMessage={`You're no longer going to ${title}.`}>
          Not going<span className="sr-only"> to {title}</span>
        </PlannerButton>
      </li>,
    ];
  };

  return (
    <section aria-labelledby="conflict-status-heading" className="flex flex-col gap-2">
      <ConflictWatch keys={report.conflicts.map(conflictKey)}>
        <div aria-live="polite" className={`flex gap-2.5 rounded-xl border px-4 py-2.5 ${box}`}>
          <Icon aria-hidden="true" className={`mt-0.5 h-5 w-5 shrink-0 ${icon}`} />
          <div className="flex min-w-0 flex-1 flex-col gap-1 text-sm text-[var(--ink)]">
            <h2 id="conflict-status-heading" className="font-semibold">
              {conflictHeadline(report)}
            </h2>

            {report.status === "conflicts" ? (
              <ul className="flex flex-col gap-2.5">
                {report.conflicts.map((conflict, index) => {
                  const [first, second] = conflict.sides;
                  const when = `${overlapWindow(conflict)} (Beirut time), ${overlapDates(conflict)}`;
                  const sameCourse =
                    first.kind === "meeting" && second.kind === "meeting" && first.plan_course_id === second.plan_course_id;
                  const fix = { key: conflictKey(conflict), names: sameCourse ? `${label(first).text}'s meetings` : `${label(first).text} and ${label(second).text}` };
                  // Both sides of one course need its fixes once.
                  const fixes = sameCourse ? fixesFor(first, fix) : [...fixesFor(first, fix), ...fixesFor(second, fix)];
                  return (
                    <li key={`${fix.key}-${index}`} className="flex flex-col gap-1.5 border-t border-[var(--danger-100)] pt-2 first:border-t-0 first:pt-0">
                      <p>
                        {sameCourse ? (
                          <>
                            Two of {link(first)}&apos;s {link(second, "meetings")} overlap on {when}.
                          </>
                        ) : (
                          <>
                            {link(first)} and {link(second)} overlap on {when}.
                          </>
                        )}
                      </p>
                      <ul aria-label={`Fixes for ${fix.names}`} className="flex flex-wrap items-start gap-1.5">
                        {fixes}
                      </ul>
                    </li>
                  );
                })}
              </ul>
            ) : null}

            {report.unknown.length && report.status !== "empty" ? (
              <p>
                No times yet:{" "}
                {report.unknown.map((unknown, index) => (
                  <span key={unknown.plan_course_id}>
                    {index ? ", " : ""}
                    <a href={`#course-${unknown.plan_course_id}`} className={LINK}>
                      {courses.get(unknown.plan_course_id)?.code ?? "a course"}
                    </a>
                  </span>
                ))}
                .
              </p>
            ) : null}
          </div>
        </div>
      </ConflictWatch>

      {report.invalid.length ? (
        <div className="rounded-xl border border-[var(--danger)] bg-white px-4 py-2.5 text-sm text-[var(--ink)]">
          <h3 className="font-semibold">Times to fix</h3>
          <ul className="mt-1 flex list-disc flex-col gap-1 pl-5">
            {report.invalid.map((invalid) => (
              <li key={`${label(invalid).href}-${invalid.reason}`}>
                {link(invalid)}:{" "}
                {invalid.kind === "meeting"
                  ? invalidMeetingHelp(invalid, meetings.get(invalid.meeting_id), plan)
                  : invalidItemHelp(invalid, items.get(invalid.item_id))}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
