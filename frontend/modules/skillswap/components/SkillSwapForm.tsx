"use client";

import { useActionState, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { SkillSwapFormState } from "../actions";
import {
  MEETING_METHOD_OPTIONS,
  MEETING_METHODS,
  SKILLSWAP_LIMITS,
  validateSkillSwapForm,
  type SkillSwapFieldErrors,
  type SkillSwapFormValues,
} from "../schema";
import styles from "../skillswap.module.css";

type SkillSwapFormProps = {
  /** createSkillSwapPost, or updateSkillSwapPost bound to the post's id. */
  action: (state: SkillSwapFormState, formData: FormData) => Promise<SkillSwapFormState>;
  initialValues: SkillSwapFormValues;
  submitLabel: string;
  pendingLabel: string;
  cancelHref: string;
};

const REQUIRED_ORDER = ["canTeach", "wantsToLearn"] as const;

/** The SkillSwap template: two skills, meeting method, availability, details. */
export function SkillSwapForm({ action, initialValues, submitLabel, pendingLabel, cancelHref }: SkillSwapFormProps) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(action, undefined);
  const [values, setValues] = useState(initialValues);
  const [clientErrors, setClientErrors] = useState<SkillSwapFieldErrors>({});
  const [discarding, setDiscarding] = useState(false);

  // A failed save returns what was typed; show it and its errors.
  const [returned, setReturned] = useState(state);
  if (returned !== state) {
    setReturned(state);
    if (state?.values) setValues(state.values);
    setClientErrors({});
  }

  const errors: SkillSwapFieldErrors = { ...state?.errors, ...clientErrors };
  const dirty = (Object.keys(initialValues) as (keyof SkillSwapFormValues)[]).some((key) => values[key] !== initialValues[key]);

  function update(field: keyof SkillSwapFormValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    if (clientErrors[field]) setClientErrors((current) => ({ ...current, [field]: undefined }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    const result = validateSkillSwapForm(values);
    if (result.success) {
      setClientErrors({});
      return;
    }
    event.preventDefault();
    setClientErrors(result.errors);
    // The first field with a problem takes focus.
    const first = [...REQUIRED_ORDER, "availability", "details"].find((field) => result.errors[field as keyof SkillSwapFieldErrors]);
    if (first) requestAnimationFrame(() => document.getElementById(first)?.focus());
  }

  return (
    <form action={formAction} onSubmit={handleSubmit} noValidate className={`${styles.form} plain-form`}>
      <div className={styles.boxes}>
        <SkillBox
          id="canTeach"
          label="I can teach"
          color="#7A1E36"
          placeholder="e.g. Python for CMPS 200, guitar basics, Excel formulas"
          value={values.canTeach}
          max={SKILLSWAP_LIMITS.canTeach}
          error={errors.canTeach}
          onChange={(value) => update("canTeach", value)}
        />
        <SkillBox
          id="wantsToLearn"
          label="I want to learn"
          color="#174A80"
          placeholder="e.g. Conversational French, photo editing, chess openings"
          value={values.wantsToLearn}
          max={SKILLSWAP_LIMITS.wantsToLearn}
          error={errors.wantsToLearn}
          onChange={(value) => update("wantsToLearn", value)}
        />
      </div>

      <fieldset className={styles.group} aria-describedby={errors.meetingMethod ? "meetingMethod-error" : undefined}>
        <legend className={styles.legend}>Meeting method</legend>
        <div className={styles.methods}>
          {MEETING_METHODS.map((method) => (
            <label key={method} className={styles.method}>
              <input
                type="radio"
                name="meetingMethod"
                value={method}
                checked={values.meetingMethod === method}
                onChange={() => update("meetingMethod", method)}
              />
              {values.meetingMethod === method ? "✓ " : ""}
              {MEETING_METHOD_OPTIONS[method]}
            </label>
          ))}
        </div>
        <FieldError id="meetingMethod-error" message={errors.meetingMethod} />
      </fieldset>

      <label htmlFor="availability" className={`${styles.field} ${styles.fieldFull}`}>
        Availability (optional)
        <input
          id="availability"
          name="availability"
          dir="auto"
          value={values.availability}
          onChange={(event) => update("availability", event.target.value)}
          placeholder="e.g. Weekday evenings, Saturday mornings"
          aria-invalid={Boolean(errors.availability) || undefined}
          aria-describedby={errors.availability ? "availability-error" : undefined}
          className={styles.input}
        />
        <FieldError id="availability-error" message={errors.availability} />
      </label>

      <label htmlFor="details" className={`${styles.field} ${styles.fieldFull}`}>
        <span className={styles.fieldHead}>
          <span>Extra details (optional)</span>
          <Counter id="details-count" length={values.details.trim().length} max={SKILLSWAP_LIMITS.details} />
        </span>
        <textarea
          id="details"
          name="details"
          rows={3}
          dir="auto"
          value={values.details}
          onChange={(event) => update("details", event.target.value)}
          placeholder="Your level, what a session could look like, where you'd like to meet"
          aria-invalid={Boolean(errors.details) || undefined}
          aria-describedby={`details-count${errors.details ? " details-error" : ""}`}
          className={styles.area}
        />
        <FieldError id="details-error" message={errors.details} />
      </label>

      {state?.error ? (
        <p role="alert" className={styles.formAlert}>
          {state.error}
        </p>
      ) : null}

      {discarding ? (
        <div role="alert" className={styles.confirm}>
          <span className={styles.confirmText}>Discard this skill swap?</span>
          <div className={styles.buttons}>
            <button type="button" onClick={() => setDiscarding(false)} className={`${styles.pill} ${styles.white} ${styles.btn}`}>
              Keep editing
            </button>
            <button type="button" onClick={() => router.push(cancelHref)} className={`${styles.pill} ${styles.danger} ${styles.btn}`}>
              Discard
            </button>
          </div>
        </div>
      ) : null}

      <div className={styles.actions}>
        {dirty ? (
          <button type="button" onClick={() => setDiscarding(true)} className={`${styles.pill} ${styles.soft} ${styles.btn}`}>
            Cancel
          </button>
        ) : (
          <Link href={cancelHref} className={`${styles.pill} ${styles.soft} ${styles.btn}`}>
            Cancel
          </Link>
        )}
        <button type="submit" disabled={pending} className={`${styles.pill} ${styles.primary} ${styles.btn}`}>
          {pending ? pendingLabel : submitLabel}
        </button>
      </div>
    </form>
  );
}

type SkillBoxProps = {
  id: "canTeach" | "wantsToLearn";
  label: string;
  color: string;
  placeholder: string;
  value: string;
  max: number;
  error?: string;
  onChange: (value: string) => void;
};

function SkillBox({ id, label, color, placeholder, value, max, error, onChange }: SkillBoxProps) {
  return (
    <label htmlFor={id} className={styles.field}>
      <span className={styles.fieldHead}>
        <span>
          <span aria-hidden="true" className={styles.dot} style={{ background: color }} />
          {label}
          <span aria-hidden="true" className={styles.req}>
            *
          </span>
        </span>
        <Counter id={`${id}-count`} length={value.trim().length} max={max} />
      </span>
      <textarea
        id={id}
        name={id}
        rows={4}
        dir="auto"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-required="true"
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={`${id}-count${error ? ` ${id}-error` : ""}`}
        className={styles.area}
      />
      <FieldError id={`${id}-error`} message={error} />
    </label>
  );
}

function Counter({ id, length, max }: { id: string; length: number; max: number }) {
  const over = length > max;
  return (
    <span id={id} className={`${styles.count} ${over ? styles.countOver : ""}`}>
      {length}/{max}
      {over ? <span className="sr-only"> characters, too long</span> : null}
    </span>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <span id={id} role="alert" className={styles.error}>
      {message}
    </span>
  );
}
