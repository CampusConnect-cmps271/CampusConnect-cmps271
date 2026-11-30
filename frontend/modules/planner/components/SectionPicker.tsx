"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { chooseSections } from "../actions";
import type { CalendarWeekData } from "../calendar";
import { overlapText, previewKey, previewOverlaps, previewSlots, previewWeeks, type SectionPreview } from "../preview";
import { chosenCrns, linkedPrompt, sectionCountLabel, type SectionOption, type SessionLine } from "../sections";
import type { ImportedSemester, PlannedCourse } from "../types";
import { PRIMARY_BUTTON, SECONDARY_BUTTON, useHydrated } from "./FormBits";
import { usePlanPage } from "./PlanPageContext";
import { CONFLICT_ICON } from "./styles";

type SectionPickerProps = {
  planId: string;
  planned: Pick<PlannedCourse, "plan_course_id" | "code" | "name">;
  semester: ImportedSemester;
  options: readonly SectionOption[];
  /** CRNs chosen now, preselected. */
  chosen: readonly string[];
  /** Typed meetings that choosing a section replaces. */
  typedMeetings: number;
  /** Every calendar week and the class dates, for the preview. */
  calendar: { weeks: readonly CalendarWeekData[]; term: { starts_on: string; ends_on: string } };
};

/** The CRNs the form has chosen now: the section, then one per linked group shown for it. */
function formCrns(form: HTMLFormElement, options: readonly SectionOption[]): string[] {
  const data = new FormData(form);
  const option = options.find((candidate) => candidate.crn === data.get("crn"));
  if (!option) return [];
  return chosenCrns(
    option.crn,
    option.linked.map((_, index) => String(data.get(`linked-${option.crn}-${index}`) ?? "")),
  );
}

function sessionText(line: SessionLine): string {
  return [line.when ?? "Time to be announced", line.type, line.location, line.instructor].filter(Boolean).join(" · ");
}

function Sessions({ lines }: { lines: readonly SessionLine[] }) {
  if (!lines.length) return <p className="text-xs text-[var(--ink-soft)]">No meeting times listed.</p>;
  return (
    <ul className="flex flex-col gap-0.5 text-xs text-[var(--ink-soft)]">
      {lines.map((line, index) => (
        <li key={index}>{sessionText(line)}</li>
      ))}
    </ul>
  );
}

/**
 * Choose a planned course's section from AUB's imported schedule, plus a
 * section linked to it (a lab or recitation). The times fill in from the
 * schedule; the student never types them. Works without JavaScript: every
 * section's linked choices are shown, and only the chosen section's count.
 * With JavaScript, the choice is previewed on the calendar as it changes,
 * with what it would overlap.
 */
export function SectionPicker({ planId, planned, semester, options, chosen, typedMeetings, calendar }: SectionPickerProps) {
  const [state, formAction, pending] = useActionState(chooseSections, undefined);
  const hydrated = useHydrated();
  const initial = options.find((option) => chosen.includes(option.crn))?.crn ?? (options.length === 1 ? options[0].crn : "");
  const [selected, setSelected] = useState(initial);
  const headingId = `section-picker-${planned.plan_course_id}`;
  const statusId = `${headingId}-status`;
  const overlapId = `${headingId}-overlap`;

  // The calendar previews whatever the form has chosen: read after each change, once the linked choices are drawn.
  const page = usePlanPage();
  const setPreview = page?.setPreview;
  const form = useRef<HTMLFormElement>(null);
  const [edits, setEdits] = useState(0);
  useEffect(() => {
    if (!setPreview || !form.current) return;
    const crns = formCrns(form.current, options);
    const option = options.find((candidate) => candidate.crn === crns[0]);
    const linked = new Map(option?.linked.flatMap((group) => group.options.map((choice) => [choice.crn, choice.meetings] as const)) ?? []);
    setPreview(
      option
        ? {
            planCourseId: planned.plan_course_id,
            code: planned.code,
            replaces: [`course:${planned.plan_course_id}`, ...chosen.map((crn) => `section:${crn}`)],
            sections: crns.map((crn) => ({ crn, meetings: crn === option.crn ? option.meetings : (linked.get(crn) ?? []) })),
          }
        : null,
    );
  }, [selected, edits, options, planned, chosen, setPreview]);
  // Closing the picker (Cancel, or saving) takes the preview off the calendar.
  useEffect(() => () => setPreview?.(null), [setPreview]);

  // What the choice would overlap, across the term.
  const preview: SectionPreview | null = page?.preview?.planCourseId === planned.plan_course_id ? page.preview : null;
  const key = previewKey(preview);
  const overlap = useMemo(
    () => (preview ? overlapText(previewOverlaps(previewWeeks(calendar.weeks, previewSlots(calendar.term, preview), preview))) : null),
    // The key stands for the preview: the same sections overlap the same things.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, calendar],
  );

  // Opened by a link or right after adding the course: move focus here, so the next Tab is a section.
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3 rounded-lg border border-[var(--maroon)] bg-[var(--maroon-50)] p-3">
      <div>
        <h4 id={headingId} ref={heading} tabIndex={-1} className="text-sm font-semibold text-[var(--ink)] focus:outline-none">
          Choose a section of {planned.code}
        </h4>
        <p className="text-xs text-[var(--ink-soft)]">
          {sectionCountLabel(options.length)} in AUB&apos;s {semester.name} schedule
        </p>
      </div>

      {typedMeetings > 0 ? (
        <p className="rounded-md border border-[var(--danger)] bg-white px-3 py-2 text-sm text-[var(--danger)]">
          Choosing a section replaces the {typedMeetings === 1 ? "time" : `${typedMeetings} times`} you typed for {planned.code}.
        </p>
      ) : null}

      <form ref={form} action={formAction} onChange={() => setEdits((count) => count + 1)} className="flex flex-col gap-3" aria-describedby={statusId}>
        <input type="hidden" name="planId" value={planId} />
        <input type="hidden" name="planCourseId" value={planned.plan_course_id} />

        <fieldset className="flex flex-col gap-2">
          <legend className="sr-only">Sections of {planned.code}</legend>
          {options.map((option) => {
            const inputId = `${headingId}-${option.crn}`;
            const showLinked = option.linked.length > 0 && (!hydrated || selected === option.crn);
            const overlapHere = overlap !== null && selected === option.crn;
            return (
              <div key={option.crn} className="rounded-md border border-[var(--border)] bg-white px-3 py-2">
                <div className="flex items-start gap-2">
                  <input
                    id={inputId}
                    type="radio"
                    name="crn"
                    value={option.crn}
                    checked={selected === option.crn}
                    onChange={() => setSelected(option.crn)}
                    aria-describedby={overlapHere ? overlapId : undefined}
                    className="mt-1 h-5 w-5 shrink-0 accent-[var(--maroon)]"
                  />
                  <div className="min-w-0 flex-1">
                    <label htmlFor={inputId} className="text-sm font-medium text-[var(--ink)]">
                      Section {option.section} · CRN {option.crn}
                      {option.types.length ? ` · ${option.types.join(" / ")}` : ""}
                    </label>
                    <Sessions lines={option.sessions} />
                    {option.instructors.length ? (
                      <p className="text-xs text-[var(--ink-soft)]">Instructors: {option.instructors.join(", ")}</p>
                    ) : null}
                    {option.linked.length && !showLinked ? (
                      <p className="text-xs text-[var(--ink-soft)]">
                        Linked: {option.linked.flatMap((group) => group.options.map((linked) => `CRN ${linked.crn}`)).join(", ")}
                      </p>
                    ) : null}
                    {/* Where the calendar isn't beside the picker (phones and tablets), the overlap is said here. */}
                    {overlapHere ? (
                      <p id={overlapId} className="mt-0.5 flex items-start gap-1 text-xs font-semibold text-[var(--danger)] lg:hidden">
                        <CONFLICT_ICON aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0" />
                        {overlap}
                      </p>
                    ) : null}
                  </div>
                </div>

                {showLinked
                  ? option.linked.map((group, groupIndex) => {
                      const prompt = linkedPrompt(option, group);
                      const groupName = `linked-${option.crn}-${groupIndex}`;
                      return (
                        <fieldset key={group.kind} className="mt-2 flex flex-col gap-1 border-t border-[var(--border)] pt-2 pl-6">
                          <legend className="text-sm text-[var(--ink)]">{prompt}</legend>
                          {group.options.length === 1 ? (
                            <label className="flex items-start gap-2 text-sm text-[var(--ink)]">
                              <input
                                type="checkbox"
                                name={groupName}
                                value={group.options[0].crn}
                                defaultChecked={chosen.length === 0 || chosen.includes(group.options[0].crn)}
                                className="mt-1"
                              />
                              <span>
                                Add {group.options[0].label}
                                <Sessions lines={group.options[0].sessions} />
                              </span>
                            </label>
                          ) : (
                            <>
                              {group.options.map((linked) => (
                                <label key={linked.crn} className="flex items-start gap-2 text-sm text-[var(--ink)]">
                                  <input
                                    type="radio"
                                    name={groupName}
                                    value={linked.crn}
                                    defaultChecked={chosen.includes(linked.crn)}
                                    className="mt-1"
                                  />
                                  <span>
                                    {linked.label}
                                    <Sessions lines={linked.sessions} />
                                  </span>
                                </label>
                              ))}
                              <label className="flex items-start gap-2 text-sm text-[var(--ink)]">
                                <input
                                  type="radio"
                                  name={groupName}
                                  value=""
                                  defaultChecked={!group.options.some((linked) => chosen.includes(linked.crn))}
                                  className="mt-1"
                                />
                                <span>Not now</span>
                              </label>
                            </>
                          )}
                        </fieldset>
                      );
                    })
                  : null}
              </div>
            );
          })}
        </fieldset>

        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" disabled={pending} className={PRIMARY_BUTTON}>
            {pending ? "Saving…" : "Use this section"}
          </button>
          <Link href={`/planner/${planId}#course-${planned.plan_course_id}`} className={`inline-flex items-center ${SECONDARY_BUTTON}`}>
            Cancel
          </Link>
          <p id={statusId} role="status" aria-live="polite" className="text-sm text-[var(--danger)]">
            {pending ? "" : state?.message}
          </p>
          {/* After each change of choice, what the calendar now previews. */}
          <p aria-live="polite" className="sr-only">
            {preview && (edits > 0 || selected !== initial) ? `Previewed on the calendar. ${overlap ?? "No overlaps"}.` : ""}
          </p>
        </div>
      </form>
    </section>
  );
}
