"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import type { SkillSwapFormState } from "../actions";
import {
  MEETING_METHOD_OPTIONS,
  MEETING_METHODS,
  readSkillSwapForm,
  SKILLSWAP_LIMITS,
  validateSkillSwapForm,
  type SkillSwapFieldErrors,
  type SkillSwapFormValues,
} from "../schema";
import { CHOICE, FIELD, FOCUS, PRIMARY_BUTTON } from "./styles";

type SkillSwapFormProps = {
  /** createSkillSwapPost, or updateSkillSwapPost bound to the post's id. */
  action: (state: SkillSwapFormState, formData: FormData) => Promise<SkillSwapFormState>;
  initialValues: SkillSwapFormValues;
  submitLabel: string;
  pendingLabel: string;
  cancelHref: string;
};

const LABEL_CLASS = "block text-sm font-semibold text-[var(--ink)]";

/** Said when the save never reached the server; what was typed stays. */
const UNREACHABLE = "We couldn't reach CampusConnect. Check your connection and try again.";

/**
 * The SkillSwap template: two boxes, meeting method, availability, details.
 * Nothing typed is lost: a refusal, a failure or a dropped connection keeps
 * the form as it was, and focus goes to the first field to fix.
 */
export function SkillSwapForm({
  action,
  initialValues,
  submitLabel,
  pendingLabel,
  cancelHref,
}: SkillSwapFormProps) {
  // A save that never reached the server (offline, timed out) returns the
  // typed values like any other failure. Redirects after a save still go.
  async function save(previous: SkillSwapFormState, formData: FormData): Promise<SkillSwapFormState> {
    try {
      return await action(previous, formData);
    } catch (error) {
      unstable_rethrow(error);
      return { values: readSkillSwapForm(formData), error: UNREACHABLE };
    }
  }

  const [state, formAction, pending] = useActionState(save, undefined);
  const [values, setValues] = useState(initialValues);
  const [clientErrors, setClientErrors] = useState<SkillSwapFieldErrors>({});
  const formRef = useRef<HTMLFormElement>(null);
  // Bumped when field errors appear, to move focus to the first one.
  const [focusRequest, setFocusRequest] = useState(0);

  // A failed save returns what was typed; show it and its errors.
  const [returned, setReturned] = useState(state);
  if (returned !== state) {
    setReturned(state);
    if (state?.values) setValues(state.values);
    setClientErrors({});
    if (state?.errors && Object.keys(state.errors).length > 0) setFocusRequest((request) => request + 1);
  }

  useEffect(() => {
    if (focusRequest === 0) return;
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [focusRequest]);

  const errors: SkillSwapFieldErrors = { ...state?.errors, ...clientErrors };

  function update(field: keyof SkillSwapFormValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    if (clientErrors[field]) setClientErrors((current) => ({ ...current, [field]: undefined }));
  }

  // Submitted here rather than by React's own form action, because React
  // resets a form after its action runs, and the reset unchecks the meeting
  // method a failed save should keep. `action` stays for no-JS submits.
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = validateSkillSwapForm(values);
    if (!result.success) {
      setClientErrors(result.errors);
      setFocusRequest((request) => request + 1);
      return;
    }
    setClientErrors({});
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  return (
    <form ref={formRef} action={formAction} onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <SkillBox
          id="canTeach"
          label="I can teach"
          placeholder="e.g. Python for CMPS 200, guitar basics, Excel formulas"
          value={values.canTeach}
          max={SKILLSWAP_LIMITS.canTeach}
          error={errors.canTeach}
          onChange={(value) => update("canTeach", value)}
        />
        <SkillBox
          id="wantsToLearn"
          label="I want to learn"
          placeholder="e.g. Conversational French, photo editing, chess openings"
          value={values.wantsToLearn}
          max={SKILLSWAP_LIMITS.wantsToLearn}
          error={errors.wantsToLearn}
          onChange={(value) => update("wantsToLearn", value)}
        />
      </div>

      <fieldset aria-describedby={errors.meetingMethod ? "meetingMethod-error" : undefined}>
        <legend className={LABEL_CLASS}>Meeting method</legend>
        <div className="mt-2 flex flex-wrap gap-3">
          {MEETING_METHODS.map((method) => (
            <label key={method} className={CHOICE}>
              <input
                type="radio"
                name="meetingMethod"
                value={method}
                checked={values.meetingMethod === method}
                onChange={() => update("meetingMethod", method)}
                className="size-4 accent-[var(--maroon)]"
              />
              {MEETING_METHOD_OPTIONS[method]}
            </label>
          ))}
        </div>
        <FieldError id="meetingMethod-error" message={errors.meetingMethod} />
      </fieldset>

      <div className="flex flex-col gap-1">
        <label htmlFor="availability" className={LABEL_CLASS}>
          Availability <span className="font-normal text-[var(--ink-soft)]">(optional)</span>
        </label>
        <input
          id="availability"
          name="availability"
          value={values.availability}
          onChange={(event) => update("availability", event.target.value)}
          placeholder="e.g. Weekday evenings, Saturday mornings"
          aria-invalid={Boolean(errors.availability) || undefined}
          aria-describedby={errors.availability ? "availability-error" : undefined}
          className={FIELD}
        />
        <FieldError id="availability-error" message={errors.availability} />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="details" className={LABEL_CLASS}>
          Extra details <span className="font-normal text-[var(--ink-soft)]">(optional)</span>
        </label>
        <textarea
          id="details"
          name="details"
          rows={4}
          value={values.details}
          onChange={(event) => update("details", event.target.value)}
          placeholder="Your level, what a session could look like, where you'd like to meet…"
          aria-invalid={Boolean(errors.details) || undefined}
          aria-describedby={`details-count${errors.details ? " details-error" : ""}`}
          className={`${FIELD} resize-y`}
        />
        <Counter id="details-count" length={values.details.trim().length} max={SKILLSWAP_LIMITS.details} />
        <FieldError id="details-error" message={errors.details} />
      </div>

      {state?.error ? (
        <p role="alert" className="rounded-lg border border-[var(--danger-100)] bg-[var(--danger-50)] px-3 py-2 text-sm text-[var(--danger)]">
          {state.error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} aria-busy={pending || undefined} className={`${PRIMARY_BUTTON} px-5`}>
          {pending ? pendingLabel : submitLabel}
        </button>
        <Link
          href={cancelHref}
          className={`inline-flex min-h-11 items-center rounded-md px-2 text-sm font-semibold text-[var(--ink-soft)] hover:underline ${FOCUS}`}
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}

type SkillBoxProps = {
  id: "canTeach" | "wantsToLearn";
  label: string;
  placeholder: string;
  value: string;
  max: number;
  error?: string;
  onChange: (value: string) => void;
};

function SkillBox({ id, label, placeholder, value, max, error, onChange }: SkillBoxProps) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-[var(--border)] bg-white p-4 shadow-[var(--shadow-sm)]">
      <label htmlFor={id} className="text-base font-semibold text-[var(--ink)]">
        {label}
      </label>
      <textarea
        id={id}
        name={id}
        rows={6}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={`${id}-count${error ? ` ${id}-error` : ""}`}
        className={`${FIELD} resize-y`}
      />
      <Counter id={`${id}-count`} length={value.trim().length} max={max} />
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}

function Counter({ id, length, max }: { id: string; length: number; max: number }) {
  const over = length > max;
  return (
    <p id={id} className={`text-right text-xs tabular-nums ${over ? "font-semibold text-[var(--danger)]" : "text-[var(--ink-soft)]"}`}>
      {length}/{max}
      {over ? <span className="sr-only"> characters, too long</span> : null}
    </p>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-sm text-[var(--danger)]">
      {message}
    </p>
  );
}
