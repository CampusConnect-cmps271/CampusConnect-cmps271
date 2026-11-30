
import "server-only";

import * as z from "zod";

import { requireUser, type CurrentUser } from "@/modules/auth";
import { log } from "@/modules/logging";
import { getDisplayNames } from "@/modules/profiles";
import { createClient } from "@/lib/supabase/server";

import {
  NOTIFICATION_TYPES,
  type NotificationItem,
  type NotificationSummary,
  type NotificationType,
} from "./types";

/** Number of notifications in the bell and notifications page. */
export const NOTIFICATIONS_SHOWN = 20;

const NOTIFICATION_COLUMNS =
  "id, type, actor_id, conversation_id, post_id, comment_id, event_id, club_announcement_id, created_at, read_at";

type NotificationRow = {
  id: string;
  type: string;
  actor_id: string | null;
  conversation_id: string | null;
  post_id: string | null;
  comment_id: string | null;
  event_id: string | null;
  club_announcement_id: string | null;
  created_at: string;
  read_at: string | null;
};

type SupabaseServerClient =
  Awaited<ReturnType<typeof createClient>>;

const isKnownType = (
  type: string,
): type is NotificationType =>
  (NOTIFICATION_TYPES as readonly string[]).includes(type);

/** Read titles only for posts accessible to the student. */
async function readPostTitles(
  supabase: SupabaseServerClient,
  postIds: string[],
): Promise<Record<string, string>> {
  if (postIds.length === 0) {
    return {};
  }

  const { data, error } = await supabase
    .from("posts")
    .select("id, title")
    .in("id", postIds);

  if (error || !data) {
    log.error("notifications.post_titles.read_failure", {
      count: postIds.length,
      code: error?.code ?? null,
    });

    return {};
  }

  return Object.fromEntries(
    (data as { id: string; title: string }[]).map(
      (row) => [row.id, row.title],
    ),
  );
}

/** Read titles only for events accessible through RLS. */
async function readEventTitles(
  supabase: SupabaseServerClient,
  eventIds: string[],
): Promise<Record<string, string>> {
  if (eventIds.length === 0) {
    return {};
  }

  const { data, error } = await supabase
    .from("events")
    .select("id, title")
    .in("id", eventIds)
    .eq("status", "published");

  if (error || !data) {
    log.error("notifications.event_titles.read_failure", {
      count: eventIds.length,
      code: error?.code ?? null,
    });

    return {};
  }

  return Object.fromEntries(
    (data as { id: string; title: string }[]).map(
      (row) => [row.id, row.title],
    ),
  );
}

type ClubAnnouncementInfo = { title: string; clubName: string; clubSlug: string };

/**
 * Titles and clubs of published announcements, in one request, read through
 * RLS: an announcement taken down, or a club the student can't see, is left
 * out, and its notification falls back to plain words.
 */
async function readClubAnnouncements(
  supabase: SupabaseServerClient,
  announcementIds: string[],
): Promise<Record<string, ClubAnnouncementInfo>> {
  if (announcementIds.length === 0) {
    return {};
  }

  const { data, error } = await supabase
    .from("club_announcements")
    .select("id, title, club:clubs(slug, name)")
    .in("id", announcementIds)
    .eq("status", "published");

  if (error || !data) {
    log.error("notifications.club_announcements.read_failure", {
      count: announcementIds.length,
      code: error?.code ?? null,
    });

    return {};
  }

  type Row = { id: string; title: string; club: { slug: string; name: string } | { slug: string; name: string }[] | null };
  return Object.fromEntries(
    (data as Row[]).flatMap((row) => {
      const club = Array.isArray(row.club) ? row.club[0] : row.club;
      return club ? [[row.id, { title: row.title, clubName: club.name, clubSlug: club.slug }] as const] : [];
    }),
  );
}

/** Build notification items with accessible names and titles. */
async function toItems(
  supabase: SupabaseServerClient,
  rows: NotificationRow[],
): Promise<NotificationItem[]> {
  const known = rows.filter(
    (row) => isKnownType(row.type),
  );

  const actorIds = [
    ...new Set(
      known.flatMap((row) =>
        row.actor_id ? [row.actor_id] : [],
      ),
    ),
  ];

  const postIds = [
    ...new Set(
      known.flatMap((row) =>
        row.post_id ? [row.post_id] : [],
      ),
    ),
  ];

  const eventIds = [
    ...new Set(
      known.flatMap((row) =>
        row.type === "event_reminder" && row.event_id
          ? [row.event_id]
          : [],
      ),
    ),
  ];

  const announcementIds = [
    ...new Set(
      known.flatMap((row) =>
        row.type === "club_announcement" && row.club_announcement_id
          ? [row.club_announcement_id]
          : [],
      ),
    ),
  ];

  const [names, postTitles, eventTitles, announcements] =
    await Promise.all([
      getDisplayNames(actorIds),
      readPostTitles(supabase, postIds),
      readEventTitles(supabase, eventIds),
      readClubAnnouncements(supabase, announcementIds),
    ]);

  return known.map((row) => ({
    id: row.id,
    type: row.type as NotificationType,

    actorName: row.actor_id
      ? (names[row.actor_id] ?? null)
      : null,

    postTitle: row.post_id
      ? (postTitles[row.post_id] ?? null)
      : null,

    conversationId: row.conversation_id,
    postId: row.post_id,
    commentId: row.comment_id,

    eventId: row.event_id,

    eventTitle: row.event_id
      ? (eventTitles[row.event_id] ?? null)
      : null,

    clubAnnouncementId: row.club_announcement_id,
    announcementTitle: row.club_announcement_id ? (announcements[row.club_announcement_id]?.title ?? null) : null,
    clubName: row.club_announcement_id ? (announcements[row.club_announcement_id]?.clubName ?? null) : null,
    clubSlug: row.club_announcement_id ? (announcements[row.club_announcement_id]?.clubSlug ?? null) : null,

    createdAt: row.created_at,
    read: row.read_at !== null,
  }));
}

/**
 * Read the signed-in student's unread count.
 * The header continues rendering if this query fails.
 */
export async function countMyUnreadNotifications():
  Promise<number | null> {
  const user = await requireUser();
  const supabase = await createClient();
  return readUnreadCount(supabase, user.id);
}

async function readUnreadCount(supabase: SupabaseServerClient, userId: string): Promise<number | null> {
  const { count, error } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("recipient_id", userId)
    .is("read_at", null);

  if (error || typeof count !== "number") {
    log.error(
      "notifications.unread_count.read_failure",
      { code: error?.code ?? "no_count" },
      { userId },
    );

    return null;
  }

  return count;
}

/** Read the signed-in student's newest notifications. */
export async function listMyNotifications():
  Promise<NotificationItem[]> {
  const user = await requireUser();
  const supabase = await createClient();
  return toItems(supabase, await readNotificationRows(supabase, user.id));
}

async function readNotificationRows(supabase: SupabaseServerClient, userId: string): Promise<NotificationRow[]> {
  const { data, error } = await supabase
    .from("notifications")
    .select(NOTIFICATION_COLUMNS)
    .eq("recipient_id", userId)
    .order("created_at", { ascending: false })
    .limit(NOTIFICATIONS_SHOWN);

  if (error) {
    log.error(
      "notifications.list.read_failure",
      { code: error.code ?? null },
      { userId },
    );

    throw new Error(
      "Failed to load your notifications.",
    );
  }

  return (data ?? []) as NotificationRow[];
}

/** Read the bell's unread count and latest notifications. */
export async function getMyNotificationSummary():
  Promise<NotificationSummary> {
  const user = await requireUser();
  return getNotificationSummaryForUser(user);
}

/** Server-only: pass the user already verified by getCurrentUser/requireUser.
 * Route handlers do not share React's render cache. Reuse their verified
 * identity and RLS client instead of doing two more Auth/profile lookups.
 */
export async function getNotificationSummaryForUser(user: CurrentUser): Promise<NotificationSummary> {
  const supabase = await createClient();
  const rows = await readNotificationRows(supabase, user.id);
  // A short page contains every visible notification, including unknown types.
  const [unreadCount, items] = await Promise.all([
    rows.length < NOTIFICATIONS_SHOWN
      ? rows.filter((row) => row.read_at === null).length
      : readUnreadCount(supabase, user.id),
    toItems(supabase, rows),
  ]);

  return {
    unreadCount:
      unreadCount ??
      items.filter((item) => !item.read).length,

    items,
  };
}

/** Read one notification, scoped to the current student. */
export async function getMyNotification(
  id: string,
): Promise<NotificationItem | null> {
  if (!z.uuid().safeParse(id).success) {
    return null;
  }

  const user = await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("notifications")
    .select(NOTIFICATION_COLUMNS)
    .eq("id", id)
    .eq("recipient_id", user.id)
    .maybeSingle<NotificationRow>();

  if (error || !data) {
    return null;
  }

  const [item] = await toItems(supabase, [data]);

  return item ?? null;
}
