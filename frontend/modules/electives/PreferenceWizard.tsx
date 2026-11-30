"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import { updatePreferences } from "./actions";
import { loadSemesterSuggestions } from "./suggestions-action";
import { preferenceValues, type ElectivePreferences } from "./schema";
import type { OfferingOptions, SemesterSuggestions } from "./offering-options";
import styles from "./electives.module.css";

type ListKey = "interests" | "goals" | "instructors" | "attributes" | "done";

/** The limits are the ones the saved preferences already enforce. */
const LISTS: Record<ListKey, { label: string; plural: string; max: number; maxChars?: number; totalChars?: number; step: number; placeholder: string }> = {
  interests: { label: "Interests", plural: "interests", max: 10, maxChars: 60, step: 0, placeholder: "e.g. cryptography" },
  goals: { label: "Learning goals", plural: "learning goals", max: 10, totalChars: 1000, step: 0, placeholder: "What would you like to learn?" },
  instructors: { label: "Instructors (any of these)", plural: "instructors", max: 10, maxChars: 300, step: 2, placeholder: "Type a name" },
  attributes: { label: "Required course attributes (all of these)", plural: "attributes", max: 10, maxChars: 300, step: 2, placeholder: "Type an attribute" },
  done: { label: "Completed course codes", plural: "course codes", max: 60, maxChars: 32, step: 3, placeholder: "e.g. CMPS 200" },
};
const KEYS = Object.keys(LISTS) as ListKey[];

const STEPS = ["Interests", "Workload", "Schedule", "History"] as const;
const WORKLOADS = [
  { value: "light", label: "Light", text: "Less weekly work" },
  { value: "moderate", label: "Moderate", text: "A balanced amount" },
  { value: "heavy", label: "Heavy", text: "Ready for a challenge" },
] as const;
const PRESETS = [
  { label: "MWF", days: ["M", "W", "F"] },
  { label: "TR", days: ["T", "R"] },
  { label: "MW", days: ["M", "W"] },
  { label: "Any days", days: [] as string[] },
];
const DAY_NAMES: Record<string, string> = { M: "Mon", T: "Tue", W: "Wed", R: "Thu", F: "Fri", S: "Sat", U: "Sun" };
const DAY_ORDER = ["M", "T", "W", "R", "F", "S", "U"];

const split = (value: string | undefined) => (value ?? "").split(",").map((part) => part.trim()).filter(Boolean);

/**
 * Adds what was typed to a list: comma-separated names, trimmed, without
 * duplicates, within the limits. Whatever can't be added stays in `rest`
 * with a message, so no typed text is lost.
 */
function commit(key: ListKey, raw: string, current: string[]): { items: string[]; rest: string; error?: string } {
  const rule = LISTS[key];
  const items = [...current];
  const rest: string[] = [];
  let error: string | undefined;
  for (const part of split(raw)) {
    if (items.some((item) => item.toLocaleLowerCase() === part.toLocaleLowerCase())) continue;
    if (key === "interests" && !/[\p{L}\p{N}]/u.test(part)) {
      error = "Use letters or numbers.";
      rest.push(part);
    } else if (rule.maxChars && part.length > rule.maxChars) {
      error = `Each entry can be up to ${rule.maxChars} characters.`;
      rest.push(part);
    } else if (items.length >= rule.max) {
      error = `Up to ${rule.max} ${rule.plural}.`;
      rest.push(part);
    } else if (rule.totalChars && [...items, part].join(", ").length > rule.totalChars) {
      error = `Up to ${rule.totalChars.toLocaleString("en-US")} characters in total.`;
      rest.push(part);
    } else {
      items.push(part);
    }
  }
  return { items, rest: rest.join(", "), error };
}

type PreferenceWizardProps = {
  initial: ElectivePreferences | null;
  offeringOptions: OfferingOptions;
};

export function PreferenceWizard({ initial, offeringOptions }: PreferenceWizardProps) {
  const [state, action, pending] = useActionState(updatePreferences, { status: "idle" }, "/electives/preferences");
  const [saved] = useState(() => preferenceValues(initial));

  const [step, setStep] = useState(0);
  const [view, setView] = useState<"edit" | "done">("edit");
  const [workload, setWorkload] = useState<string>(saved.preferred_workload);
  const [semester, setSemester] = useState(saved.semester_id ?? "");
  const [days, setDays] = useState<string[]>(() => split(saved.meeting_days));
  const [start, setStart] = useState(saved.earliest_start ?? "");
  const [end, setEnd] = useState(saved.latest_end ?? "");
  const [lists, setLists] = useState<Record<ListKey, string[]>>(() => ({
    interests: split(saved.interests),
    goals: split(saved.academic_goals),
    instructors: split(saved.instructors),
    attributes: split(saved.attributes),
    done: split(saved.completed_course_codes),
  }));
  const [drafts, setDrafts] = useState<Record<ListKey, string>>({ interests: "", goals: "", instructors: "", attributes: "", done: "" });
  const [problems, setProblems] = useState<Partial<Record<ListKey, string>>>({});
  const [more, setMore] = useState(() => split(saved.instructors).length > 0 || split(saved.attributes).length > 0);
  const [scheduleNotice, setScheduleNotice] = useState("");
  const [suggestions, setSuggestions] = useState<Record<string, SemesterSuggestions>>({});
  const requested = useRef(new Set<string>());

  // The server's answer: the success screen only after a save, and on an error the first affected step.
  const [handled, setHandled] = useState(state);
  if (handled !== state) {
    setHandled(state);
    if (state.status === "saved") setView("done");
    if (state.status === "error") {
      const e = state.errors ?? {};
      const steps = [
        e.interests || e.academic_goals ? 0 : null,
        e.preferred_workload ? 1 : null,
        e.offering_preferences ? 2 : null,
        e.completed_course_codes ? 3 : null,
      ].filter((value): value is number => value !== null);
      setView("edit");
      if (steps.length) setStep(Math.min(...steps));
    }
  }

  // Suggestions for a semester are read once, when it is picked and the schedule step is open.
  useEffect(() => {
    if (step !== 2 || !semester || requested.current.has(semester)) return;
    requested.current.add(semester);
    void loadSemesterSuggestions(semester).then((result) => setSuggestions((previous) => ({ ...previous, [semester]: result })));
  }, [step, semester]);

  const hasScheduleFilters = (nextLists: Record<ListKey, string[]>) =>
    days.length > 0 || Boolean(start) || Boolean(end) || nextLists.instructors.length > 0 || nextLists.attributes.length > 0;

  /** Adds typed text for the given lists; returns the new lists and which ones could not take it all. */
  function flush(keys: ListKey[]) {
    const nextLists = { ...lists };
    const nextDrafts = { ...drafts };
    const nextProblems = { ...problems };
    for (const key of keys) {
      const result = commit(key, drafts[key], lists[key]);
      nextLists[key] = result.items;
      nextDrafts[key] = result.rest;
      if (result.error) nextProblems[key] = result.error;
      else delete nextProblems[key];
    }
    setLists(nextLists);
    setDrafts(nextDrafts);
    setProblems(nextProblems);
    return { lists: nextLists, problems: keys.filter((key) => nextProblems[key]) };
  }

  function typeInto(key: ListKey, value: string) {
    // A comma finishes what came before it.
    const cut = value.lastIndexOf(",");
    if (cut === -1) {
      setDrafts((previous) => ({ ...previous, [key]: value }));
      return;
    }
    const result = commit(key, value.slice(0, cut), lists[key]);
    setLists((previous) => ({ ...previous, [key]: result.items }));
    setDrafts((previous) => ({ ...previous, [key]: [result.rest, value.slice(cut + 1).trimStart()].filter(Boolean).join(", ") }));
    setProblems((previous) => ({ ...previous, [key]: result.error }));
  }

  function addTyped(key: ListKey) {
    const result = commit(key, drafts[key], lists[key]);
    setLists((previous) => ({ ...previous, [key]: result.items }));
    setDrafts((previous) => ({ ...previous, [key]: result.rest }));
    setProblems((previous) => ({ ...previous, [key]: result.error }));
  }

  function remove(key: ListKey, label: string) {
    setLists((previous) => ({ ...previous, [key]: previous[key].filter((item) => item !== label) }));
    setProblems((previous) => ({ ...previous, [key]: undefined }));
  }

  function next() {
    const result = flush(KEYS.filter((key) => LISTS[key].step === step));
    if (result.problems.length) return;
    setStep((current) => Math.min(3, current + 1));
  }

  function save() {
    const result = flush(KEYS);
    if (result.problems.length) {
      setStep(Math.min(...result.problems.map((key) => LISTS[key].step)));
      return;
    }
    // The saved preferences cannot hold schedule filters without a semester; say so instead of dropping them.
    if (!semester && hasScheduleFilters(result.lists)) {
      setScheduleNotice("Choose a semester to keep these schedule filters, or clear them to save without one.");
      setStep(2);
      return;
    }
    setScheduleNotice("");
    const form = new FormData();
    form.set("interests", result.lists.interests.join(", "));
    form.set("preferred_workload", workload);
    form.set("academic_goals", result.lists.goals.join(", "));
    form.set("completed_course_codes", result.lists.done.join(", "));
    if (semester) {
      form.set("semester_id", semester);
      form.set("instructors", result.lists.instructors.join(", "));
      form.set("attributes", result.lists.attributes.join(", "));
      form.set("earliest_start", start);
      form.set("latest_end", end);
      for (const day of days) form.append("meeting_days", day);
    }
    startTransition(() => action(form));
  }

  function clearScheduleFilters() {
    setDays([]);
    setStart("");
    setEnd("");
    setLists((previous) => ({ ...previous, instructors: [], attributes: [] }));
    setDrafts((previous) => ({ ...previous, instructors: "", attributes: "" }));
    setProblems((previous) => ({ ...previous, instructors: undefined, attributes: undefined }));
    setScheduleNotice("");
  }

  const errorText = (key: "interests" | "academic_goals" | "preferred_workload" | "offering_preferences" | "completed_course_codes") =>
    state.status === "error" ? state.errors?.[key]?.join(" ") : undefined;

  const sameDays = (preset: string[]) => preset.length === days.length && preset.every((day) => days.includes(day));
  const picked = suggestions[semester];

  const tagField = (key: ListKey, serverError?: string) => {
    const rule = LISTS[key];
    const message = problems[key] ?? serverError;
    return (
      <div className={styles.tagField}>
        <div className={styles.tagHead}>
          <strong>{rule.label}</strong>
          <span className={styles.count}>
            {lists[key].length} of {rule.max}
          </span>
        </div>
        <form
          className={`${styles.tagForm} plain-form`}
          onSubmit={(event) => {
            event.preventDefault();
            addTyped(key);
          }}
        >
          <input
            dir="auto"
            aria-label={rule.label}
            aria-invalid={Boolean(message)}
            placeholder={rule.placeholder}
            value={drafts[key]}
            onChange={(event) => typeInto(key, event.target.value)}
            list={key === "instructors" && picked ? "elective-instructors" : key === "attributes" && picked ? "elective-attributes" : undefined}
            autoComplete="off"
            className={styles.input}
          />
          <button type="submit" className={`${styles.add} ${styles.btn}`}>
            Add
          </button>
        </form>
        {message ? (
          <p role="alert" className={styles.fieldError}>
            {message}
          </p>
        ) : null}
        <div className={styles.tags}>
          {lists[key].map((label) => (
            <button key={label} type="button" onClick={() => remove(key, label)} aria-label={`Remove ${label}`} className={`${styles.tag} ${styles.btn}`}>
              {label} <X size={14} strokeWidth={2} aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>
    );
  };

  if (view === "done") {
    const n = lists.interests.length;
    const load = WORKLOADS.find((item) => item.value === workload)?.label ?? "Moderate";
    return (
      <div className={styles.card}>
        <div role="status" className={styles.done}>
          <span aria-hidden="true" className={styles.doneMark}>
            <Check size={30} strokeWidth={2.2} />
          </span>
          <h2 className={styles.stepTitle}>Preferences saved</h2>
          <p className={styles.stepText}>
            {load} workload · {n} {n === 1 ? "interest" : "interests"}
          </p>
          <Link href="/electives/recommendations" className={`${styles.pill} ${styles.primary} ${styles.btn}`}>
            View elective recommendations
          </Link>
          <button
            type="button"
            onClick={() => {
              setView("edit");
              setStep(0);
            }}
            className={`${styles.pill} ${styles.ghost} ${styles.btn}`}
          >
            Edit preferences
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <nav aria-label="Steps" className={styles.steps}>
        {STEPS.map((label, index) => (
          <button
            key={label}
            type="button"
            onClick={() => {
              flush(KEYS.filter((key) => LISTS[key].step === step));
              setStep(index);
            }}
            aria-current={index === step ? "step" : "false"}
            className={`${styles.stepButton} ${index === step ? styles.stepOn : ""}`}
          >
            <span aria-hidden="true" className={`${styles.bar} ${index <= step ? styles.barOn : ""}`} />
            {label}
          </button>
        ))}
      </nav>

      <div className={styles.card}>
        {state.status === "error" && state.message ? (
          <p role="alert" className={styles.alert}>
            {state.message}
          </p>
        ) : null}

        {step === 0 ? (
          <div className={styles.stack}>
            <div className={styles.stepHead}>
              <h2 className={styles.stepTitle}>What are you curious about?</h2>
              <p className={styles.stepText}>Add a few topics and we&apos;ll rank matching electives higher. You can skip this.</p>
            </div>
            {tagField("interests", errorText("interests"))}
            {tagField("goals", errorText("academic_goals"))}
          </div>
        ) : null}

        {step === 1 ? (
          <div className={styles.stack}>
            <div className={styles.stepHead}>
              <h2 className={styles.stepTitle}>How much work can you take on?</h2>
              <p className={styles.stepText}>Choose the workload that fits your semester.</p>
            </div>
            <div role="group" aria-label="Preferred workload" className={styles.loads}>
              {WORKLOADS.map((item) => {
                const on = workload === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setWorkload(item.value)}
                    aria-pressed={on}
                    className={`${styles.load} ${on ? styles.loadOn : ""} ${styles.btn}`}
                  >
                    <span className={styles.loadText}>
                      <strong>{item.label}</strong>
                      <span>{item.text}</span>
                    </span>
                    <span aria-hidden="true" className={styles.loadMark}>
                      {on ? "✓" : ""}
                    </span>
                  </button>
                );
              })}
            </div>
            {errorText("preferred_workload") ? (
              <p role="alert" className={styles.fieldError}>
                {errorText("preferred_workload")}
              </p>
            ) : null}
          </div>
        ) : null}

        {step === 2 ? (
          <div className={styles.stack}>
            <div className={styles.stepHead}>
              <h2 className={styles.stepTitle}>When should it fit?</h2>
              <p className={styles.stepText}>Pick a semester to set days and times, or keep all courses.</p>
            </div>
            {offeringOptions.unavailable ? (
              <p role="status" className={styles.stepText}>
                Semester options are temporarily unavailable. Reload to try again.
              </p>
            ) : null}
            <div role="group" aria-label="Semester" className={styles.chips}>
              <button type="button" onClick={() => setSemester("")} aria-pressed={semester === ""} className={`${styles.chip} ${semester === "" ? styles.chipOn : ""} ${styles.btn}`}>
                All catalogue courses
              </button>
              {semester && !offeringOptions.semesters.some((item) => item.id === semester) ? (
                <button type="button" aria-pressed className={`${styles.chip} ${styles.chipOn} ${styles.btn}`}>
                  Saved semester {semester} (unavailable)
                </button>
              ) : null}
              {offeringOptions.semesters.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSemester(item.id);
                    setScheduleNotice("");
                  }}
                  aria-pressed={semester === item.id}
                  className={`${styles.chip} ${semester === item.id ? styles.chipOn : ""} ${styles.btn}`}
                >
                  {item.name}
                </button>
              ))}
            </div>

            {!semester && hasScheduleFilters(lists) ? (
              <div className={styles.keep}>
                <p className={styles.stepText}>Your schedule filters are kept. Choose a semester to use them.</p>
                <button type="button" onClick={clearScheduleFilters} className={`${styles.pill} ${styles.soft} ${styles.btn}`}>
                  Clear schedule filters
                </button>
              </div>
            ) : null}
            {scheduleNotice ? (
              <p role="alert" className={styles.fieldError}>
                {scheduleNotice}
              </p>
            ) : null}
            {errorText("offering_preferences") ? (
              <p role="alert" className={styles.fieldError}>
                {errorText("offering_preferences")}
              </p>
            ) : null}

            {semester ? (
              <div className={styles.stack}>
                <div className={styles.tagField}>
                  <strong>Days you can attend</strong>
                  <div className={styles.chips}>
                    {PRESETS.map((preset) => (
                      <button key={preset.label} type="button" onClick={() => setDays(preset.days)} aria-pressed={sameDays(preset.days)} className={`${styles.chip} ${sameDays(preset.days) ? styles.chipOn : ""} ${styles.btn}`}>
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <div className={styles.chips}>
                    {DAY_ORDER.map((day) => (
                      <button
                        key={day}
                        type="button"
                        onClick={() => setDays((previous) => (previous.includes(day) ? previous.filter((item) => item !== day) : [...previous, day]))}
                        aria-pressed={days.includes(day)}
                        className={`${styles.chip} ${days.includes(day) ? styles.chipOn : ""} ${styles.btn}`}
                      >
                        {DAY_NAMES[day]}
                      </button>
                    ))}
                  </div>
                  <span className={styles.stepText}>{days.length ? "Every class meeting must fall on a selected day." : "Nothing selected means any day."}</span>
                </div>

                <div className={styles.times}>
                  <label className={styles.timeLabel}>
                    Start no earlier than
                    <input type="time" value={start} onChange={(event) => setStart(event.target.value)} className={styles.input} />
                  </label>
                  <label className={styles.timeLabel}>
                    Finish by
                    <input type="time" value={end} onChange={(event) => setEnd(event.target.value)} className={styles.input} />
                  </label>
                </div>

                <button type="button" onClick={() => setMore((open) => !open)} aria-expanded={more} className={`${styles.pill} ${styles.soft} ${styles.btn} ${styles.selfStart}`}>
                  {more ? "Hide instructor and attribute filters" : "+ Instructors and attributes"}
                </button>
                {more ? (
                  <div className={styles.stack}>
                    {tagField("instructors")}
                    {tagField("attributes")}
                    <datalist id="elective-instructors">{picked?.instructors.map((name) => <option key={name} value={name} />)}</datalist>
                    <datalist id="elective-attributes">{picked?.attributes.map((name) => <option key={name} value={name} />)}</datalist>
                  </div>
                ) : null}

                <p className={styles.stepText}>
                  Sections with unlisted days or times can&apos;t match those filters. Prerequisite and registration checks are advisory. Offerings provided by{" "}
                  <a href="https://resis.org/" target="_blank" rel="noreferrer">
                    Resis
                  </a>
                  .
                </p>
              </div>
            ) : null}
          </div>
        ) : null}

        {step === 3 ? (
          <div className={styles.stack}>
            <div className={styles.stepHead}>
              <h2 className={styles.stepTitle}>What have you already taken?</h2>
              <p className={styles.stepText}>Optional and self-reported. These are not verified academic records.</p>
            </div>
            {tagField("done", errorText("completed_course_codes"))}
          </div>
        ) : null}

        <div className={styles.footer}>
          <button type="button" onClick={() => setStep((current) => Math.max(0, current - 1))} disabled={step === 0} className={`${styles.pill} ${styles.soft} ${styles.btn}`}>
            Back
          </button>
          <div className={styles.footerRight}>
            {step < 3 ? (
              <button type="button" onClick={save} disabled={pending} className={`${styles.pill} ${styles.ghost} ${styles.btn}`}>
                {pending ? "Saving…" : "Save and finish"}
              </button>
            ) : null}
            {step < 3 ? (
              <button type="button" onClick={next} className={`${styles.pill} ${styles.primary} ${styles.btn}`}>
                Continue
              </button>
            ) : (
              <button type="button" onClick={save} disabled={pending} className={`${styles.pill} ${styles.primary} ${styles.btn}`}>
                {pending ? "Saving…" : "Save preferences"}
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
