import type { BoardSearch, SearchField } from "./search";

/**
 * How SkillSwap text is shown (SCRUM-305): the words a search matched, and
 * web addresses as links that say where they go. Pure, so the board, the
 * post page and the unit tests share it.
 */

/** A run of plain text, marked when it is what the search matched. */
export type TextRun = { kind: "text"; text: string; match: boolean };

/** A web address: http or https only, shown by its domain. */
export type TextLink = { kind: "link"; href: string; domain: string };

export type TextPart = TextRun | TextLink;

const URL_CANDIDATE = /https?:\/\/[^\s<>"]+/giu;

/** Punctuation that ends a sentence rather than an address, Arabic included. */
const TRAILING = new Set([".", ",", ";", ":", "!", "?", "'", '"', "»", "”", "’", "،", "؛", ")", "]", "}"]);

const count = (text: string, character: string) => text.split(character).length - 1;

/** "(see https://x.com/a)." → "https://x.com/a", but keeps Python_(language). */
function trimAddress(candidate: string): string {
  let address = candidate;
  while (address.length > 0) {
    const last = address.at(-1)!;
    if (!TRAILING.has(last)) break;
    if (last === ")" && count(address, "(") >= count(address, ")")) break;
    address = address.slice(0, -1);
  }
  return address;
}

/** The address as a link, or null when it isn't a usable web address. */
function toLink(address: string): TextLink | null {
  try {
    const url = new URL(address);
    if ((url.protocol !== "http:" && url.protocol !== "https:") || !url.hostname) return null;
    // URL gives international domains in their xn-- form, so a look-alike
    // domain can't pass for a familiar one.
    return { kind: "link", href: url.href, domain: url.hostname.replace(/^www\./, "") };
  } catch {
    return null;
  }
}

/**
 * The text's web addresses as links, the rest as text. Only http(s): an
 * email address or a phone number stays plain text, so nothing here opens
 * a mail or phone app. Contact happens through in-app messages.
 */
export function linkParts(text: string): Array<TextLink | { kind: "text"; text: string }> {
  const parts: Array<TextLink | { kind: "text"; text: string }> = [];
  let rest = 0;

  for (const found of text.matchAll(URL_CANDIDATE)) {
    const address = trimAddress(found[0]);
    const link = toLink(address);
    if (!link) continue;
    if (found.index > rest) parts.push({ kind: "text", text: text.slice(rest, found.index) });
    parts.push(link);
    rest = found.index + address.length;
  }

  if (rest < text.length) parts.push({ kind: "text", text: text.slice(rest) });
  return parts;
}

const escapeRegExp = (term: string) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The text split around each place the term appears, ignoring case, as the
 * board's ILIKE search finds it: the whole term, with %, _ and other symbols
 * taken literally.
 */
export function highlight(text: string, term: string): TextRun[] {
  if (!text) return [];
  if (!term) return [{ kind: "text", text, match: false }];

  const runs: TextRun[] = [];
  let rest = 0;
  for (const found of text.matchAll(new RegExp(escapeRegExp(term), "giu"))) {
    if (found.index > rest) runs.push({ kind: "text", text: text.slice(rest, found.index), match: false });
    runs.push({ kind: "text", text: found[0], match: true });
    rest = found.index + found[0].length;
  }
  if (rest < text.length) runs.push({ kind: "text", text: text.slice(rest), match: false });
  return runs;
}

/** SkillSwap text ready to show: links, and the term marked in the rest. */
export function skillSwapText(text: string, term = ""): TextPart[] {
  return linkParts(text).flatMap((part): TextPart[] => (part.kind === "link" ? [part] : highlight(part.text, term)));
}

/** The parts read as plain text, a link by its domain. */
export function partsText(parts: TextPart[]): string {
  return parts.map((part) => (part.kind === "link" ? part.domain : part.text)).join("");
}

export type ReasonLine = { field: SearchField; label: "Offers" | "Wants"; parts: TextPart[] };

/**
 * Why a card fits, in plain words: "Offers: Python · Wants: Calculus". The
 * term is marked only in the box that was searched, since that is the match.
 */
export function matchReason(
  swap: { canTeach: string; wantsToLearn: string },
  search: Pick<BoardSearch, "q" | "field">,
): ReasonLine[] {
  return [
    { field: "teach", label: "Offers", parts: skillSwapText(swap.canTeach, search.field === "teach" ? search.q : "") },
    { field: "learn", label: "Wants", parts: skillSwapText(swap.wantsToLearn, search.field === "learn" ? search.q : "") },
  ];
}

/** The reason as one line of text, e.g. for a test or a summary. */
export function reasonText(lines: ReasonLine[]): string {
  return lines.map((line) => `${line.label}: ${partsText(line.parts)}`).join(" · ");
}

/** "Computer Science · Class of 2027", leaving out what the student hasn't added. */
export function posterFacts(profile: { major: string | null; graduationYear: number | null }): string {
  return [profile.major?.trim() || null, profile.graduationYear ? `Class of ${profile.graduationYear}` : null]
    .filter(Boolean)
    .join(" · ");
}

/** How many interests a preview shows. */
export const PREVIEW_INTERESTS = 3;

/**
 * The search's result, said in words for the live region: "2 skill swaps
 * where someone can teach “python”." Empty when nothing was searched.
 */
export function resultCountText(shown: number, hasMore: boolean, search: Pick<BoardSearch, "q" | "field">): string {
  if (!search.q) return "";
  const amount = shown === 0 ? "No" : hasMore ? `More than ${shown}` : String(shown);
  const noun = shown === 1 && !hasMore ? "skill swap" : "skill swaps";
  const who = search.field === "learn" ? "wants to learn" : "can teach";
  return `${amount} ${noun} where someone ${who} “${search.q}”.`;
}

/** What a page says after the student's own action. */
export const NOTICES = {
  posted: "Skill swap posted.",
  saved: "Changes saved.",
  deleted: "Skill swap deleted.",
} as const;

export type Notice = keyof typeof NOTICES;

export function readNotice(value: string | null | undefined): Notice | null {
  return value && Object.hasOwn(NOTICES, value) ? (value as Notice) : null;
}
