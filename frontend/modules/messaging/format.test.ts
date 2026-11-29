import { describe, expect, it } from "vitest";
import { byCampusDay, countBadge, inboxTitle, initialOf, messagePreview, PREVIEW_LENGTH, unreadMessagesText, unreadText } from "./format";

describe("messagePreview", () => {
  it("keeps a short message as it is", () => {
    expect(messagePreview("See you at 5")).toBe("See you at 5");
  });

  it("collapses line breaks and repeated spaces into one line", () => {
    expect(messagePreview("  Line one\n\n  line   two\t")).toBe("Line one line two");
  });

  it("keeps a message of exactly the limit whole", () => {
    const text = "a".repeat(PREVIEW_LENGTH);
    expect(messagePreview(text)).toBe(text);
  });

  it("cuts a long message at a word boundary and adds an ellipsis", () => {
    const text = "word ".repeat(30);
    const preview = messagePreview(text);

    expect(preview.length).toBeLessThanOrEqual(PREVIEW_LENGTH);
    expect(preview.endsWith("word…")).toBe(true);
  });

  it("hard-cuts one long word that fills the preview", () => {
    const preview = messagePreview("x".repeat(150));

    expect(preview).toBe(`${"x".repeat(PREVIEW_LENGTH - 1)}…`);
  });

  it("marks a preview the database already cut at 100 characters", () => {
    expect(messagePreview("y".repeat(100)).endsWith("…")).toBe(true);
  });
});

describe("inbox words", () => {
  it("gives a name its initial", () => {
    expect(initialOf("Maya Saleh")).toBe("M");
    expect(initialOf("  omar")).toBe("O");
    expect(initialOf("")).toBe("?");
  });

  it("says how many conversations are unread, the same everywhere", () => {
    expect(unreadText(2)).toBe("2 unread conversations");
    expect(unreadText(1)).toBe("1 unread conversation");
    expect(unreadText(0)).toBe("");
    expect(unreadText(null)).toBe("");
    expect(inboxTitle(2)).toBe("(2) Messages · CampusConnect");
    expect(inboxTitle(0)).toBe("Messages · CampusConnect");
  });

  it("says how many messages of a conversation are unread", () => {
    expect(unreadMessagesText(1)).toBe("1 unread message");
    expect(unreadMessagesText(3)).toBe("3 unread messages");
    expect(countBadge(3)).toBe("3");
    expect(countBadge(120)).toBe("99+");
  });

  it("groups a thread by Beirut day, so a late-night message is on the next day", () => {
    const groups = byCampusDay([
      { id: "a", createdAt: "2026-11-27T20:00:00Z" }, // 22:00, 27 Nov
      { id: "b", createdAt: "2026-11-27T22:30:00Z" }, // 00:30, 28 Nov
      { id: "c", createdAt: "2026-11-28T09:00:00Z" },
    ]);
    expect(groups.map((group) => [group.day, group.messages.map((message) => message.id)])).toEqual([
      ["2026-11-27", ["a"]],
      ["2026-11-28", ["b", "c"]],
    ]);
  });
});
