"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { markAllNotificationsRead, markNotificationRead } from "../actions";
import { NOTIFICATIONS_CHANGED_EVENT } from "../events";
import { markedReadText } from "../format";
import type { NotificationItem } from "../types";

/** What the last action did: a confirmation, or a failure with Try again. */
export type NotificationFeedback =
  | { kind: "status"; text: string }
  | { kind: "error"; text: string; retry: () => void }
  | null;

const OPEN_FAILED = "Couldn't mark it as read.";
const MARK_ALL_FAILED = "Couldn't mark your notifications as read.";

type Options = {
  /** How many are unread now, for the confirmation. */
  unread: number;
  /** Called once the server has marked one (its id) or all (null) read. */
  onRead: (id: string | null) => void;
  /** Called just before going to a notification (the bell closes its panel). */
  onNavigate?: () => void;
};

/**
 * Opening a notification and "Mark all as read", shared by the bell and
 * /notifications. Each waits for the server: on success the list updates,
 * the other open views hear about it, and Mark all says what it did; on
 * failure nothing changes and the message offers Try again. Nothing fails
 * silently.
 */
export function useNotificationActions({ unread, onRead, onNavigate }: Options) {
  const router = useRouter();
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<NotificationFeedback>(null);
  const [pending, startTransition] = useTransition();

  const changed = () => window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));

  function open(item: NotificationItem, href: string) {
    setFeedback(null);
    if (item.read) {
      onNavigate?.();
      router.push(href);
      return;
    }

    setOpeningId(item.id);
    startTransition(async () => {
      const result = await markNotificationRead(item.id).catch(() => ({ ok: false }));
      setOpeningId(null);
      if (!result.ok) {
        setFeedback({ kind: "error", text: OPEN_FAILED, retry: () => open(item, href) });
        return;
      }
      onRead(item.id);
      changed();
      onNavigate?.();
      router.push(href);
    });
  }

  function markAll() {
    if (unread === 0) return;
    const count = unread;
    setFeedback(null);
    startTransition(async () => {
      const result = await markAllNotificationsRead().catch(() => ({ ok: false }));
      if (!result.ok) {
        setFeedback({ kind: "error", text: MARK_ALL_FAILED, retry: markAll });
        return;
      }
      onRead(null);
      changed();
      setFeedback({ kind: "status", text: markedReadText(count) });
    });
  }

  return { open, markAll, openingId, pending, feedback };
}
