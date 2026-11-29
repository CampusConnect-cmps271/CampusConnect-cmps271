import { describe, expect, it } from "vitest";
import {
  badgeText,
  bellLabel,
  groupNotifications,
  markedReadText,
  notificationHref,
  notificationSentence,
  notificationWhen,
  TITLE_LENGTH,
} from "./format";

const base = {
  id: "00000000-0000-4000-8000-0000000000f1",
  actorName: "Ali Hassan",
  postTitle: "Study group tonight",
  conversationId: "00000000-0000-4000-8000-0000000000c1",
  postId: "00000000-0000-4000-8000-0000000000a1",
  commentId: null as string | null,
};

describe("notificationSentence", () => {
  it("builds the sentence for each type", () => {
    expect(notificationSentence({ ...base, type: "message" })).toBe("Ali Hassan sent you a message");
    expect(notificationSentence({ ...base, type: "post_comment" })).toBe(
      'Ali Hassan commented on your post "Study group tonight"',
    );
    expect(notificationSentence({ ...base, type: "comment_reply" })).toBe(
      "Ali Hassan replied to your comment",
    );
    expect(notificationSentence({ ...base, type: "content_removed", actorName: null })).toBe(
      'Your post "Study group tonight" was removed by a moderator',
    );
  });

  it("falls back when the name or title cannot be read", () => {
    expect(notificationSentence({ ...base, type: "message", actorName: null })).toBe(
      "A student sent you a message",
    );
    expect(notificationSentence({ ...base, type: "post_comment", postTitle: null })).toBe(
      "Ali Hassan commented on your post",
    );
    expect(notificationSentence({ ...base, type: "content_removed", postTitle: null })).toBe(
      "Your post was removed by a moderator",
    );
  });

  it("speaks of a removed comment when there is no post", () => {
    expect(notificationSentence({ ...base, type: "content_removed", postId: null })).toBe(
      "Your comment was removed by a moderator",
    );
  });

  it("shortens a long title onto one line", () => {
    const sentence = notificationSentence({
      ...base,
      type: "post_comment",
      postTitle: `Line one\n${"word ".repeat(30)}`,
    });
    const quoted = sentence.slice(sentence.indexOf('"') + 1, -1);

    expect(quoted).not.toContain("\n");
    expect(quoted.length).toBeLessThanOrEqual(TITLE_LENGTH);
    expect(quoted.endsWith("…")).toBe(true);
  });
});

describe("badgeText and bellLabel", () => {
  it.each([
    [0, "", "Notifications"],
    [1, "1", "Notifications, 1 unread"],
    [9, "9", "Notifications, 9 unread"],
    [10, "9+", "Notifications, 10 unread"],
    [250, "9+", "Notifications, 250 unread"],
  ])("%i unread shows %j", (count, badge, label) => {
    expect(badgeText(count)).toBe(badge);
    expect(bellLabel(count)).toBe(label);
  });

  it("shows nothing for a count it cannot use", () => {
    expect(badgeText(-1)).toBe("");
    expect(badgeText(Number.NaN)).toBe("");
    expect(bellLabel(Number.NaN)).toBe("Notifications");
  });
});

describe("club announcement sentences", () => {
  it("names the club and quotes the announcement, or says less when it can't be seen", () => {
    expect(
      notificationSentence({ ...base, type: "club_announcement", clubName: "Robotics Club", announcementTitle: "Build night this Friday" }),
    ).toBe('Robotics Club posted an announcement: "Build night this Friday"');
    expect(notificationSentence({ ...base, type: "club_announcement", clubName: null, announcementTitle: null })).toBe(
      "A club posted an announcement",
    );
  });
});

describe("notificationHref", () => {
  it("opens the conversation for a message", () => {
    expect(notificationHref({ ...base, type: "message" })).toBe(`/messages/${base.conversationId}`);
  });

  it("opens the exact comment or reply on its post", () => {
    const commentId = "00000000-0000-4000-8000-0000000000d1";
    for (const type of ["post_comment", "comment_reply"] as const) {
      expect(notificationHref({ ...base, type, commentId })).toBe(`/posts/${base.postId}#comment-${commentId}`);
    }
  });

  it("falls back to the post's comments when the comment is unknown", () => {
    for (const type of ["post_comment", "comment_reply"] as const) {
      expect(notificationHref({ ...base, type })).toBe(`/posts/${base.postId}#comments-heading`);
    }
  });

  it("opens a club's announcement, or the clubs directory when it can no longer be seen", () => {
    const clubAnnouncementId = "00000000-0000-4000-8000-0000000000e9";
    expect(notificationHref({ ...base, type: "club_announcement", clubAnnouncementId, clubSlug: "robotics-club" })).toBe(
      `/clubs/robotics-club/announcements/${clubAnnouncementId}`,
    );
    expect(notificationHref({ ...base, type: "club_announcement", clubAnnouncementId, clubSlug: null })).toBe("/clubs");
  });

  it("opens a notice for removed content, since the post is gone", () => {
    expect(notificationHref({ ...base, type: "content_removed" })).toBe(
      `/notifications?removed=${base.id}`,
    );
  });
});

// Also runs under TZ=UTC and TZ=Asia/Beirut (vitest.config.mts). 29 Nov 2026 is UTC+2 in Beirut.
const now = new Date("2026-11-29T12:00:00Z");

describe("notificationWhen and groupNotifications", () => {
  it("says when in Beirut time", () => {
    expect(notificationWhen("2026-11-29T07:15:00Z", now)).toBe("09:15");
    expect(notificationWhen("2026-11-28T16:00:00Z", now)).toBe("Yesterday, 18:00");
    expect(notificationWhen("2026-10-18T11:05:00Z", now)).toBe("18 Oct, 14:05");
  });

  it("groups newest-first items into Today and Earlier by the Beirut day", () => {
    const items = [
      { id: "a", createdAt: "2026-11-29T09:00:00Z" },
      { id: "b", createdAt: "2026-11-28T22:30:00Z" }, // 00:30 on the 29th in Beirut
      { id: "c", createdAt: "2026-11-28T21:30:00Z" }, // 23:30 on the 28th
    ];
    expect(groupNotifications(items, now).map((group) => [group.label, group.items.map((item) => item.id)])).toEqual([
      ["Today", ["a", "b"]],
      ["Earlier", ["c"]],
    ]);
    expect(groupNotifications(items.slice(2), now).map((group) => group.label)).toEqual(["Earlier"]);
    expect(groupNotifications([], now)).toEqual([]);
  });

  it("confirms what Mark all as read did", () => {
    expect(markedReadText(3)).toBe("Marked 3 notifications as read.");
    expect(markedReadText(1)).toBe("Marked 1 notification as read.");
  });
});
