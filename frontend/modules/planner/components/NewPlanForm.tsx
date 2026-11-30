"use client";

import { useActionState, useState } from "react";
import { createPlan } from "../actions";
import { AUB_CALENDAR_SOURCE, formatTermDate, type OfficialTerm } from "../terms";
import styles from "./plan.module.css";

type NewPlanFormProps = {
  /** Official terms the student has no plan for yet and whose classes haven't ended. */
  terms: readonly OfficialTerm[];
};

/** "New plan": choose a term; its dates come from the AUB academic calendar. */
export function NewPlanForm({ terms }: NewPlanFormProps) {
  const [state, formAction, pending] = useActionState(createPlan, undefined);
  const [term, setTerm] = useState(terms[0]?.term ?? "");

  // A failed create returns the chosen term; keep it selected.
  const [returned, setReturned] = useState(state);
  if (returned !== state) {
    setReturned(state);
    if (state?.term) setTerm(state.term);
  }

  if (terms.length === 0) {
    return (
      <p className={styles.small}>
        You already have a plan for every term with published AUB dates. New terms appear here
        once the Registrar publishes them.
      </p>
    );
  }

  const chosen = terms.find((official) => official.term === term);

  return (
    <form action={formAction} className={`${styles.newPlan} plain-form`} noValidate>
      <label htmlFor="new-plan-term" className={`${styles.label} ${styles.termField}`}>
          Term
          <select
            id="new-plan-term"
            name="term"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            aria-invalid={state?.error ? true : undefined}
            aria-describedby="new-plan-dates new-plan-error"
            className={styles.field}
          >
            {terms.map((official) => (
              <option key={official.term} value={official.term}>
                {official.term} ({official.aubName})
              </option>
            ))}
          </select>
      </label>

      <p id="new-plan-dates" className={`${styles.small} ${styles.datesLine}`}>
        {chosen ? (
          <>
            Classes run {formatTermDate(chosen.startsOn)} to {formatTermDate(chosen.endsOn)}, from
            the{" "}
            <a href={AUB_CALENDAR_SOURCE} target="_blank" rel="noreferrer">
              official AUB academic calendar
            </a>
            .
          </>
        ) : null}
      </p>

      <button
        type="submit"
        disabled={pending}
        className={`${styles.pill} ${styles.tall} ${styles.primary} ${styles.btn} ${styles.createButton}`}
      >
        {pending ? "Creating…" : "Create plan"}
      </button>

      <p id="new-plan-error" role="alert" className={`${styles.error} ${styles.errorLine}`}>
        {state?.error}
      </p>
    </form>
  );
}
