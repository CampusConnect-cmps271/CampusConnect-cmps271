"use client";

import { useActionState } from "react";
import { linkSemester } from "../actions";
import { importedOn } from "../sections";
import type { ImportedSemester } from "../types";
import styles from "./plan.module.css";

const RESIS_URL = "https://resis.org/";

type ScheduleLinkProps = {
  planId: string;
  /** The semester the plan is linked to, or null. */
  semester: ImportedSemester | null;
  /** Every semester with an imported schedule. */
  semesters: readonly ImportedSemester[];
  /** Resis's name for the plan's term, offered first. */
  suggestedName: string | null;
};

/**
 * Which AUB schedule the plan's class times come from (SCRUM-243): names
 * it, and links, changes or clears it.
 */
export function ScheduleLink({ planId, semester, semesters, suggestedName }: ScheduleLinkProps) {
  const [state, formAction, pending] = useActionState(linkSemester, undefined);
  if (!semester && semesters.length === 0) return null;

  const suggested = semesters.find((option) => option.name === suggestedName);
  const options = suggested ? [suggested, ...semesters.filter((option) => option !== suggested)] : semesters;
  const selectId = `schedule-link-${planId}`;

  const form = (
    <form action={formAction} className="plain-form flex flex-wrap items-end gap-2">
      <input type="hidden" name="planId" value={planId} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <label htmlFor={selectId} className="text-xs font-bold">
          AUB schedule for this plan
        </label>
        <select id={selectId} name="semesterId" defaultValue={semester?.id ?? suggested?.id ?? ""} className={styles.field}>
          {options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name} (imported {importedOn(option.synced_at)})
            </option>
          ))}
          <option value="">None</option>
        </select>
      </div>
      <button
        type="submit"
        disabled={pending}
        className={`${styles.pill} ${styles.tall} ${styles.primary} ${styles.btn}`}
      >
        {pending ? "Saving…" : semester ? "Save" : "Link"}
      </button>
      <p
        role="status"
        aria-live="polite"
        className={`w-full text-sm ${state?.ok ? styles.ok : styles.bad}`}
      >
        {pending ? "" : state?.message}
      </p>
    </form>
  );

  const source = (
    <a href={RESIS_URL} target="_blank" rel="noreferrer">
      Resis
    </a>
  );

  return (
    <section aria-label="Class times from AUB's schedule" className={styles.note}>
      {semester ? (
        <>
          <p>
            Times from AUB&apos;s <strong style={{ color: "#2B1720" }}>{semester.name}</strong> schedule via {source}, imported{" "}
            {importedOn(semester.synced_at)}. Check AUB SIS before you register.
          </p>
          <details>
            <summary>
              Change schedule
            </summary>
            <div className="mt-2">{form}</div>
          </details>
        </>
      ) : (
        <>
          <p>Link AUB&apos;s schedule (via {source}) to choose sections and fill in class times.</p>
          {form}
        </>
      )}
    </section>
  );
}
