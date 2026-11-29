/**
 * The header's unread-conversation count, shared in the browser (SCRUM-304):
 * UnreadMessagesBadge (in the menu) reads it from the server and reports it
 * here, and the Menu button's dot shows it. One fetch serves both. Pure
 * module state; nothing is stored between page loads.
 */

type Listener = () => void;

/** undefined until the badge first reports; null when the count is unknown. */
let current: number | null | undefined;
const listeners = new Set<Listener>();

export function reportUnreadConversations(count: number | null): void {
  if (count === current) return;
  current = count;
  for (const listener of listeners) listener();
}

export function subscribeUnreadConversations(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function readUnreadConversations(): number | null | undefined {
  return current;
}
