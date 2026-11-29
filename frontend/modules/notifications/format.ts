import { campusDaysAgo, formatWhen } from "@/lib/campus-time";

import type { NotificationItem } from "./types";

/** Longest title quoted in a notification sentence. */
export const TITLE_LENGTH = 60;

/** Destination for comment and reply notifications. */
export const COMMENTS_ANCHOR = "comments-heading";

const SOMEONE = "A student";

function quote(title: string): string {
  const line = title.replace(/\s+/g, " ").trim();

  const short =
    line.length > TITLE_LENGTH
      ? `${line.slice(0, TITLE_LENGTH - 1).trimEnd()}…`
      : line;

  return `"${short}"`;
}

/** Build a notification message without exposing private content. */
export function notificationSentence(
  item: Pick<
    NotificationItem,
    "type" | "actorName" | "postTitle" | "postId"
  > & Pick<NotificationItem, "eventTitle" | "clubName" | "announcementTitle">,
): string {
  const actor = item.actorName?.trim() || SOMEONE;

  const title = item.postTitle?.trim()
    ? ` ${quote(item.postTitle)}`
    : "";

  switch (item.type) {
    case "message":
      return `${actor} sent you a message`;

    case "post_comment":
      return `${actor} commented on your post${title}`;

    case "comment_reply":
      return `${actor} replied to your comment`;

    case "content_removed":
      return item.postId
        ? `Your post${title} was removed by a moderator`
        : "Your comment was removed by a moderator";

    case "event_reminder": {
      const eventName = item.eventTitle?.trim();

      return eventName
        ? `Event reminder: ${quote(eventName)} is coming up`
        : "An event you saved is coming up";
    }

    case "club_announcement": {
      const club = item.clubName?.trim() || "A club";
      const announcement = item.announcementTitle?.trim();
      return `${club} posted an announcement${announcement ? `: ${quote(announcement)}` : ""}`;
    }
  }
}

/** Short unread count for the bell badge. */
export function badgeText(count: number): string {
  if (!Number.isFinite(count) || count <= 0) {
    return "";
  }

  return count > 9
    ? "9+"
    : String(Math.floor(count));
}

/** Accessible label for the notification bell. */
export function bellLabel(count: number): string {
  if (!Number.isFinite(count) || count <= 0) {
    return "Notifications";
  }

  return `Notifications, ${Math.floor(count)} unread`;
}

/**
 * Where a notification leads: the conversation, the exact comment or reply
 * on its post (the post's comments when the comment is unknown), the event,
 * the club's announcement (the clubs directory when it can't be seen), or the
 * removal notice. The bell and /notifications use this one destination.
 */
export function notificationHref(
  item: Pick<
    NotificationItem,
    "id" | "type" | "conversationId" | "postId" | "commentId"
  > & Pick<NotificationItem, "eventId" | "clubAnnouncementId" | "clubSlug">,
): string {
  switch (item.type) {
    case "message":
      return item.conversationId
        ? `/messages/${item.conversationId}`
        : "/messages";

    case "post_comment":
    case "comment_reply":
      if (!item.postId) return "/notifications";
      return `/posts/${item.postId}#${item.commentId ? `comment-${item.commentId}` : COMMENTS_ANCHOR}`;

    case "content_removed":
      return `/notifications?removed=${item.id}`;

    case "event_reminder":
      return item.eventId
        ? `/events/${item.eventId}`
        : "/events";

    case "club_announcement":
      return item.clubSlug && item.clubAnnouncementId
        ? `/clubs/${item.clubSlug}/announcements/${item.clubAnnouncementId}`
        : "/clubs";
  }
}

/** When it happened, in Beirut: "09:15" today, "Yesterday, 18:00", "3 Nov, 10:00". */
export function notificationWhen(createdAt: string, now: Date): string {
  return formatWhen(createdAt, now);
}

/** Newest first, split into Today and Earlier (Beirut days); empty groups are left out. */
export function groupNotifications<T extends Pick<NotificationItem, "createdAt">>(
  items: readonly T[],
  now: Date,
): { label: "Today" | "Earlier"; items: T[] }[] {
  const today = items.filter((item) => campusDaysAgo(item.createdAt, now) === 0);
  const earlier = items.filter((item) => campusDaysAgo(item.createdAt, now) > 0);
  return [
    { label: "Today" as const, items: today },
    { label: "Earlier" as const, items: earlier },
  ].filter((group) => group.items.length > 0);
}

/** What "Mark all as read" did: "Marked 3 notifications as read." */
export function markedReadText(count: number): string {
  return `Marked ${count} ${count === 1 ? "notification" : "notifications"} as read.`;
}
