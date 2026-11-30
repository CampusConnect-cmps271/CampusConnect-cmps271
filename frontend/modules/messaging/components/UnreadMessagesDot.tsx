"use client";

import { useSyncExternalStore } from "react";
import { unreadText } from "../format";
import { readUnreadConversations, subscribeUnreadConversations } from "../unread-store";

/**
 * A dot on the header's Menu button while conversations are unread, so the
 * count inside the menu is not the only sign. Its words ("1 unread
 * conversation") describe the button for screen readers through
 * `describedById`. Follows UnreadMessagesBadge's count; the server's count
 * until that first reports.
 */
export function UnreadMessagesDot({ initialCount, describedById }: { initialCount: number | null; describedById: string }) {
  const reported = useSyncExternalStore(subscribeUnreadConversations, readUnreadConversations, () => undefined);
  const count = reported === undefined ? initialCount : reported;

  // The words are always there (empty when nothing is unread), so the
  // button's aria-describedby always points at something.
  return (
    <>
      {count ? (
        <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 size-3 rounded-full border-2 border-white bg-[var(--maroon)]" />
      ) : null}
      <span id={describedById} className="sr-only">
        {count ? unreadText(count) : ""}
      </span>
    </>
  );
}
