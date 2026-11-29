"use client";

import { useState } from "react";
import type { NotificationItem } from "../types";
import { NotificationFeedbackLine, NotificationList } from "./NotificationList";
import { useNotificationActions } from "./useNotificationActions";

const MARK_ALL = "inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-[var(--maroon)] hover:bg-[var(--maroon-50)] disabled:cursor-not-allowed disabled:text-[var(--ink-soft)] disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)]";

type NotificationCenterProps = {
  initialItems: NotificationItem[];
  /** When the page was rendered (ISO), so the server and browser group alike. */
  renderedAt: string;
};

/** The /notifications page's list, grouped Today / Earlier, with "Mark all as read". */
export function NotificationCenter({ initialItems, renderedAt }: NotificationCenterProps) {
  const [items, setItems] = useState(initialItems);

  // A refresh re-renders the page with the server's list.
  const [serverItems, setServerItems] = useState(initialItems);
  if (serverItems !== initialItems) {
    setServerItems(initialItems);
    setItems(initialItems);
  }

  const unread = items.filter((item) => !item.read).length;
  const { open, markAll, openingId, pending, feedback } = useNotificationActions({
    unread,
    onRead: (id) => setItems((current) => current.map((item) => (id === null || item.id === id ? { ...item, read: true } : item))),
  });

  return (
    <section
      aria-labelledby="notifications-heading"
      className="overflow-hidden rounded-xl border border-[var(--border)] bg-white text-[var(--ink)] shadow-[var(--shadow-sm)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-2">
        <h2 id="notifications-heading" className="text-base font-semibold">
          {unread > 0 ? `${unread} unread` : "All read"}
        </h2>
        <button type="button" onClick={markAll} disabled={unread === 0 || pending} className={MARK_ALL}>
          {pending && openingId === null ? "Marking…" : "Mark all as read"}
        </button>
      </div>

      <NotificationFeedbackLine feedback={feedback} />
      <NotificationList items={items} onOpen={open} openingId={openingId} now={new Date(renderedAt)} />
    </section>
  );
}
