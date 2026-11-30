/**
 * Messaging's shared classes (SCRUM-304): brand tokens from app/globals.css
 * and the team's 44px targets. Not a "use client" file, so server and client
 * components share it.
 */

export const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)]";

/** Focus ring inside the edge, for rows and scroll areas that touch their container's border. */
export const FOCUS_INSET = "focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--maroon)]";

export const PRIMARY_BUTTON = `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--maroon)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--maroon-dark)] disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS}`;

export const SECONDARY_BUTTON = `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-white px-4 py-2 text-sm font-semibold text-[var(--maroon)] hover:border-[var(--maroon-200)] hover:bg-[var(--maroon-50)] disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS}`;

/** A text link that still meets the 44px minimum. */
export const TEXT_LINK = `inline-flex min-h-11 items-center gap-1 rounded-md text-sm font-semibold text-[var(--maroon)] hover:underline ${FOCUS}`;

/** A student's round initial. */
export const AVATAR = "grid size-10 shrink-0 place-items-center rounded-full bg-[var(--maroon-100)] font-[family-name:var(--font-heading)] text-base font-bold text-[var(--maroon)]";

export const PAGE = "flex-1 px-4 py-6 sm:px-8 sm:py-8";
export const COLUMN = "mx-auto flex w-full max-w-3xl flex-col gap-4";
export const CARD = "overflow-hidden rounded-xl border border-[var(--border)] bg-white text-[var(--ink)] shadow-[var(--shadow-sm)]";
