"use client";

import { CalendarClock, Megaphone, MessageCircle, MessageSquare, Reply, ShieldAlert, type LucideIcon } from "lucide-react";
import { groupNotifications, notificationHref, notificationSentence, notificationWhen } from "../format";
import type { NotificationItem, NotificationType } from "../types";
import type { NotificationFeedback } from "./useNotificationActions";

type NotificationListProps = {
  items: NotificationItem[];
  /** Marks the item read and goes to it. */
  onOpen: (item: NotificationItem, href: string) => void;
  /** The item being opened, shown as busy. */
  openingId?: string | null;
  /** "Today" and the times count from here. */
  now: Date;
};

const FOCUS_INSET = "focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--maroon)]";

/** Each kind's icon, beside its sentence, which says the same in words. */
const ICON: Record<NotificationType, LucideIcon> = {
  message: MessageCircle,
  post_comment: MessageSquare,
  comment_reply: Reply,
  content_removed: ShieldAlert,
  event_reminder: CalendarClock,
  club_announcement: Megaphone,
};

/**
 * Notifications, newest first, under Today and Earlier. Each says what
 * happened and when, and links to the exact place; unread ones are bold,
 * tinted and dotted, and start with "Unread" for screen readers.
 */
export function NotificationList({ items, onOpen, openingId = null, now }: NotificationListProps) {
  if (items.length === 0) {
    return <p className="px-4 py-6 text-center text-sm text-[var(--ink-soft)]">You&apos;re all caught up.</p>;
  }

  return (
    <ul aria-label="Notifications">
      {groupNotifications(items, now).map((group) => (
        <li key={group.label}>
          <h3 className="border-b border-[var(--border)] bg-[var(--maroon-50)]/60 px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--ink-soft)]">
            {group.label}
          </h3>
          <ul aria-label={group.label} className="divide-y divide-[var(--border)]">
            {group.items.map((item) => {
              const href = notificationHref(item);
              const Icon = ICON[item.type];

              return (
                <li key={item.id}>
                  <a
                    href={href}
                    onClick={(event) => {
                      // Let new-tab and modifier clicks behave as links.
                      if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
                      event.preventDefault();
                      onOpen(item, href);
                    }}
                    aria-busy={openingId === item.id || undefined}
                    className={`flex min-h-14 items-start gap-3 px-4 py-3 text-sm transition-colors duration-150 hover:bg-[var(--maroon-50)] ${FOCUS_INSET} ${
                      item.read ? "text-[var(--ink-soft)]" : "bg-[var(--maroon-50)] font-semibold text-[var(--ink)]"
                    }`}
                  >
                    <Icon aria-hidden="true" className={`mt-0.5 size-4 shrink-0 ${item.read ? "" : "text-[var(--maroon)]"}`} />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="break-words">
                        {item.read ? null : <span className="sr-only">Unread: </span>}
                        {notificationSentence(item)}
                      </span>
                      <time dateTime={item.createdAt} className="text-xs font-normal tabular-nums text-[var(--ink-soft)]">
                        {openingId === item.id ? "Opening…" : notificationWhen(item.createdAt, now)}
                      </time>
                    </span>
                    {item.read ? null : <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-[var(--maroon)]" />}
                  </a>
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ul>
  );
}

/** Mark all's confirmation (said politely), or a failure with Try again (said at once). */
export function NotificationFeedbackLine({ feedback }: { feedback: NotificationFeedback }) {
  return (
    <>
      <p aria-live="polite" className={feedback?.kind === "status" ? "px-4 pt-3 text-sm font-semibold text-[var(--success)]" : "sr-only"}>
        {feedback?.kind === "status" ? feedback.text : ""}
      </p>
      {feedback?.kind === "error" ? (
        <p role="alert" className="flex flex-wrap items-center gap-x-2 px-4 pt-2 text-sm text-[var(--danger)]">
          {feedback.text}
          <button
            type="button"
            onClick={feedback.retry}
            className="inline-flex min-h-11 items-center rounded-md px-1 font-semibold underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)]"
          >
            Try again
          </button>
        </p>
      ) : null}
    </>
  );
}
