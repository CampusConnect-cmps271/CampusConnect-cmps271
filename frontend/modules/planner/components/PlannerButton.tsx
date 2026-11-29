"use client";

import { useActionState, useRef, type ReactNode } from "react";
import type { PlannerActionState } from "../actions";
import { usePlanPage } from "./PlanPageContext";
import { ICON_TARGET, TARGET } from "./styles";

type PlannerButtonProps = {
  action: (state: PlannerActionState, formData: FormData) => Promise<PlannerActionState>;
  /** Hidden fields naming what to act on: planId, planCourseId, ... */
  fields: Record<string, string>;
  children: ReactNode;
  /** The button's accessible name when it shows only an icon. */
  label?: string;
  /**
   * The page's success message, e.g. "Removed MATH 202 from your plan.". On a
   * plan page it goes to the page's status line, which outlives this button.
   */
  successMessage?: string;
  variant?: "primary" | "secondary" | "danger" | "icon";
  className?: string;
};

const VARIANTS = {
  primary: `${TARGET} px-3 bg-[var(--maroon)] text-white hover:bg-[var(--maroon-dark)] border border-[var(--maroon)]`,
  secondary: `${TARGET} px-3 border border-[var(--border)] bg-white text-[var(--ink)] hover:border-[var(--maroon)] hover:text-[var(--maroon)]`,
  danger: `${TARGET} px-3 border border-[var(--border)] bg-white text-[var(--danger)] hover:border-[var(--danger)]`,
  /** An icon-only button; give it a `label`. */
  icon: `${ICON_TARGET} text-[var(--ink-soft)] hover:bg-[var(--maroon-50)] hover:text-[var(--maroon)]`,
};

/** One planner button with its own form, so it works without JavaScript and by keyboard. */
export function PlannerButton({
  action,
  fields,
  children,
  label,
  successMessage,
  variant = "secondary",
  className = "",
}: PlannerButtonProps) {
  const page = usePlanPage();
  const button = useRef<HTMLButtonElement>(null);
  const [state, formAction, pending] = useActionState(async (previous: PlannerActionState, formData: FormData) => {
    const result = await action(previous, formData);
    // Announced before the re-render that may remove this button.
    if (result?.ok && page) page.announce(successMessage ?? result.message, button.current);
    return result;
  }, undefined);
  // On a plan page successes are announced by the page; errors stay here, beside the button.
  const message = pending || (state?.ok && page) ? "" : state?.message;

  return (
    <form action={formAction} className={`flex flex-col gap-1 ${className}`}>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button
        ref={button}
        type="submit"
        aria-label={label}
        disabled={pending}
        className={`inline-flex items-center justify-center gap-1.5 rounded-md text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)] disabled:opacity-60 ${VARIANTS[variant]}`}
      >
        {children}
      </button>
      <p role="status" aria-live="polite" className={`text-xs ${state?.ok ? "text-[var(--success)]" : "text-[var(--danger)]"}`}>
        {message}
      </p>
    </form>
  );
}
