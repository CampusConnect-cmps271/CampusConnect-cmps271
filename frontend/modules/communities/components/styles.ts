/** Shared classes for the communities pages. A plain module, so Server and Client Components can both use it. */

export const FOCUS = "focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-[#C4496A]";

export const FIELD_CLASS =
  "w-full rounded-[14px] border border-[#A8929B] bg-white px-3.5 py-2.5 text-sm text-[#2B1720] placeholder:text-[#75606A] focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-[#C4496A] aria-[invalid=true]:border-[#B42318]";

export const LABEL_CLASS = "block text-[13px] font-bold text-[#2B1720]";

const PILL = "inline-flex min-h-[38px] items-center justify-center gap-2 rounded-full px-4 text-sm font-bold transition-transform duration-[180ms] hover:-translate-y-0.5 disabled:opacity-60 motion-reduce:transition-none";

export const PRIMARY_BUTTON = `${PILL} bg-[#7A1E36] text-white ${FOCUS}`;

export const SECONDARY_BUTTON = `${PILL} bg-[#F6E9EA] text-[#2B1720] ${FOCUS}`;

export const DANGER_BUTTON = `${PILL} bg-[#FDECEA] text-[#B42318] ${FOCUS}`;

export const CARD = "rounded-[24px] bg-white p-4 shadow-[0_18px_40px_-22px_rgba(74,20,38,.4)]";

export const SECTION_HEADING = "font-[family-name:var(--font-fraunces),serif] text-lg font-semibold text-[#2B1720]";

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Beirut" });

/** "17 Nov 2026", in Beirut time. */
export function formatDate(value: string): string {
  return DATE.format(new Date(value));
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}
