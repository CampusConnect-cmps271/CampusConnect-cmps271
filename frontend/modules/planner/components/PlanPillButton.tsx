"use client";

import { useActionState, type ReactNode } from "react";
import type { PlannerActionState } from "../actions";
import styles from "./plan.module.css";

type PlanPillButtonProps = {
  action: (state: PlannerActionState, formData: FormData) => Promise<PlannerActionState>;
  /** Hidden fields naming what to act on: planId, planCourseId, ... */
  fields: Record<string, string>;
  children: ReactNode;
  /** The button's accessible name when its text alone is ambiguous. */
  label?: string;
  variant?: "primary" | "white" | "danger" | "round";
  className?: string;
};

const VARIANT = {
  primary: styles.primary,
  white: styles.white,
  danger: styles.danger,
  round: styles.round,
};

/**
 * One action button in the planner's rounded style, with its own form so it
 * works without JavaScript and by keyboard. The calendar keeps using PlannerButton.
 */
export function PlanPillButton({ action, fields, children, label, variant = "white", className = "" }: PlanPillButtonProps) {
  const [state, formAction, pending] = useActionState(action, undefined);

  return (
    <form action={formAction} className={`${styles.actionForm} plain-form ${className}`}>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button
        type="submit"
        aria-label={label}
        disabled={pending}
        className={`${styles.pill} ${VARIANT[variant]} ${styles.btn}`}
      >
        {children}
      </button>
      <p role="status" aria-live="polite" className={`${styles.actionStatus} ${state?.ok ? styles.ok : styles.bad}`}>
        {pending ? "" : state?.message}
      </p>
    </form>
  );
}
