/**
 * Credit totals in integer hundredths. Catalogue credits are numeric(5,2),
 * so every value is a whole number of hundredths and the sum is exact;
 * adding the decimals as floating-point numbers is not (1.1 + 2.2).
 */

/** "3", "3.25", 1.1 or "1.10" as hundredths (300, 325, 110, 110). */
export function creditHundredths(credits: number | string): number {
  const match = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(String(credits).trim());
  if (!match) throw new RangeError("Catalogue credits must have at most two decimal places.");
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

/** The sum of the courses' known credits; see creditSummary for how many are unknown. */
export function totalCreditHundredths(courses: readonly { credits: number | string | null }[]): number {
  return creditSummary(courses).hundredths;
}

/** 700 -> "7", 330 -> "3.3", 625 -> "6.25", the way the course pages show credits. */
export function formatCredits(hundredths: number): string {
  const whole = Math.floor(hundredths / 100);
  const fraction = String(hundredths % 100).padStart(2, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : String(whole);
}

/** "7 credits", "1 credit". */
export function creditLabel(hundredths: number): string {
  return `${formatCredits(hundredths)} ${hundredths === 100 ? "credit" : "credits"}`;
}

/** A course's credits in hundredths, or null when the catalogue value is missing or unreadable. */
export function knownCreditHundredths(credits: number | string | null | undefined): number | null {
  if (credits === null || credits === undefined) return null;
  try {
    return creditHundredths(credits);
  } catch {
    return null;
  }
}

/** "3 credits", or "Credits unknown" for a course whose catalogue value is missing. */
export function courseCreditLabel(credits: number | string | null | undefined): string {
  const hundredths = knownCreditHundredths(credits);
  return hundredths === null ? "Credits unknown" : creditLabel(hundredths);
}

/** A plan's credits: the sum of the known values, and how many courses have none. Unknown is never zero. */
export type CreditSummary = { hundredths: number; known: number; unknown: number };

export function creditSummary(courses: readonly { credits: number | string | null | undefined }[]): CreditSummary {
  let hundredths = 0;
  let known = 0;
  let unknown = 0;
  for (const course of courses) {
    const value = knownCreditHundredths(course.credits);
    if (value === null) unknown += 1;
    else {
      hundredths += value;
      known += 1;
    }
  }
  return { hundredths, known, unknown };
}

/** "+ 1 course with unknown credits", or null when every course's credits are known. */
export function unknownCreditsLabel(summary: Pick<CreditSummary, "unknown">): string | null {
  if (summary.unknown === 0) return null;
  return `+ ${summary.unknown} ${summary.unknown === 1 ? "course" : "courses"} with unknown credits`;
}
