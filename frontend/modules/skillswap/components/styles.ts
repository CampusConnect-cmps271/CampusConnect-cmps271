/**
 * SkillSwap's shared classes (SCRUM-305): brand tokens from app/globals.css
 * and the team's 44px targets. Not a "use client" file, so server and client
 * components share it.
 */

export const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)]";

export const PRIMARY_BUTTON = `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--maroon)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--maroon-dark)] disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS}`;

export const SECONDARY_BUTTON = `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-white px-4 py-2 text-sm font-semibold text-[var(--maroon)] hover:border-[var(--maroon-200)] hover:bg-[var(--maroon-50)] ${FOCUS}`;

/** A text link that still meets the 44px minimum. */
export const TEXT_LINK = `inline-flex min-h-11 items-center gap-1 rounded-md text-sm font-semibold text-[var(--maroon)] hover:underline ${FOCUS}`;

export const FIELD = `min-h-11 w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-soft)] focus:border-[var(--maroon)] focus:outline-none focus:ring-2 focus:ring-[var(--maroon-200)] aria-[invalid=true]:border-[var(--danger)]`;

/** A radio or checkbox drawn as a 44px chip; the input inside stays the control. */
export const CHOICE = "flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-[var(--border)] bg-white px-3 text-sm text-[var(--ink)] has-[:checked]:border-[var(--maroon)] has-[:checked]:bg-[var(--maroon-50)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--maroon)]";

export const CARD = "rounded-xl border border-[var(--border)] bg-white text-[var(--ink)] shadow-[var(--shadow-sm)]";

/** A student's round initial. */
export const AVATAR = "grid size-10 shrink-0 place-items-center rounded-full bg-[var(--maroon-100)] font-[family-name:var(--font-heading)] text-base font-bold text-[var(--maroon)]";
