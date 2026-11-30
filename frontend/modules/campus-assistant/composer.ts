/** What a key press in the question box should do. */
export type KeyDecision = { preventDefault: boolean; send: boolean };

type KeyLike = { key: string; shiftKey: boolean; isComposing?: boolean; keyCode?: number };

/**
 * Enter sends and Shift+Enter adds a line. Nothing happens while an input
 * method is composing (the Enter there picks a candidate, e.g. in Arabic or
 * Chinese). A plain Enter never inserts a newline; it sends only when a send
 * is allowed (not empty, not already sending).
 */
export function decideKey(event: KeyLike, canSend: boolean): KeyDecision {
  if (event.key !== "Enter" || event.shiftKey) return { preventDefault: false, send: false };
  // keyCode 229 is how some browsers report a composition key.
  if (event.isComposing || event.keyCode === 229) return { preventDefault: false, send: false };
  return { preventDefault: true, send: canSend };
}

const ARABIC = /[؀-ۿݐ-ݿࢠ-ࣿ]/;

/**
 * Splits an answer that holds English and then Arabic in one string, so the
 * two can be shown as separate paragraphs. Text with no Arabic stays whole.
 */
export function splitBilingual(text: string): { english: string; arabic: string } {
  const at = text.search(ARABIC);
  if (at === -1) return { english: text.trim(), arabic: "" };
  return { english: text.slice(0, at).trim(), arabic: text.slice(at).trim() };
}
