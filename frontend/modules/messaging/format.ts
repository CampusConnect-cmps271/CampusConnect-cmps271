import { campusDay } from "@/lib/campus-time";

/** Longest last-message preview the inbox shows, in characters. */
export const PREVIEW_LENGTH = 80;

/**
 * One line of a message for the inbox: whitespace collapsed, and cut at a word
 * boundary with an ellipsis when it is longer than `maxLength`. The database
 * sends the first 100 characters, so anything longer than 80 still shows that
 * it was cut.
 */
export function messagePreview(text: string, maxLength = PREVIEW_LENGTH): string {
  const line = text.replace(/\s+/g, " ").trim();
  if (line.length <= maxLength) return line;

  const cut = line.slice(0, maxLength - 1);
  const lastSpace = cut.lastIndexOf(" ");
  // Fall back to a hard cut when one long word fills most of the space.
  const end = lastSpace > maxLength / 2 ? lastSpace : cut.length;

  return `${cut.slice(0, end).trimEnd()}…`;
}

/** The first letter of a name, for its round initial: "M" for "Maya Saleh". */
export function initialOf(name: string): string {
  return [...name.trim()][0]?.toLocaleUpperCase("en") ?? "?";
}

/**
 * How many conversations are unread, in words: "2 unread", or "" for none.
 * The same text in the header badge, above the inbox and in the page title.
 */
export function unreadText(count: number | null | undefined): string {
  return count && count > 0 ? `${Math.floor(count)} unread` : "";
}

/** The inbox's page title: "(2) Messages · CampusConnect" while some are unread. */
export function inboxTitle(unread: number): string {
  return `${unread > 0 ? `(${unread}) ` : ""}Messages · CampusConnect`;
}

/** A thread's messages in runs of one Beirut day, oldest first, for the day separators. */
export function byCampusDay<T extends { createdAt: string }>(messages: readonly T[]): { day: string; messages: T[] }[] {
  const days: { day: string; messages: T[] }[] = [];
  for (const message of messages) {
    const day = campusDay(message.createdAt);
    const last = days.at(-1);
    if (last?.day === day) last.messages.push(message);
    else days.push({ day, messages: [message] });
  }
  return days;
}
