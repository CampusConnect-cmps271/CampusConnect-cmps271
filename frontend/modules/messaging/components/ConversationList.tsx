"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { avatarInitial, avatarTint } from "../avatar";
import { MESSAGE_ACTIVITY_EVENT, type MessageActivity } from "../events";
import { formatListTime } from "@/lib/campus-time";
import { countBadge, messagePreview, unreadMessagesText } from "../format";
import type { ConversationSummary } from "../types";
import styles from "../messages.module.css";

type ConversationListProps = {
  conversations: ConversationSummary[];
  /** When the page was rendered; relative times count from here. */
  now: string;
};

/**
 * The conversation list beside the open thread. It starts from what the
 * server sent and follows the thread's own activity (a message sent or
 * received) locally, so it stays current without asking the server again.
 */
export function ConversationList({ conversations, now }: ConversationListProps) {
  const currentId = useParams<{ id?: string }>().id;
  const [activity, setActivity] = useState<Record<string, MessageActivity>>({});

  // A fresh answer from the server replaces what was tracked locally.
  const [seen, setSeen] = useState(conversations);
  if (seen !== conversations) {
    setSeen(conversations);
    setActivity({});
  }

  useEffect(() => {
    const onActivity = (event: Event) => {
      const detail = (event as CustomEvent<MessageActivity>).detail;
      setActivity((previous) => ({ ...previous, [detail.conversationId]: detail }));
    };
    window.addEventListener(MESSAGE_ACTIVITY_EVENT, onActivity);
    return () => window.removeEventListener(MESSAGE_ACTIVITY_EVENT, onActivity);
  }, []);

  const rows = useMemo(() => {
    const byId = new Map(conversations.map((conversation) => [conversation.id, conversation]));
    // A conversation's first message adds its row; later ones update it.
    for (const item of Object.values(activity)) {
      const existing = byId.get(item.conversationId);
      if (existing && Date.parse(item.createdAt) < Date.parse(existing.lastMessageAt)) continue;
      byId.set(item.conversationId, {
        id: item.conversationId,
        otherStudent: item.otherStudent,
        lastMessagePreview: item.body,
        lastMessageAt: item.createdAt,
        // The thread that produced it is open, so it is read.
        unread: false,
        unreadCount: 0,
      });
    }
    return [...byId.values()].sort((a, b) => Date.parse(b.lastMessageAt) - Date.parse(a.lastMessageAt));
  }, [conversations, activity]);

  const nowDate = new Date(now);

  return (
    <nav aria-label="Conversations" className={styles.list}>
      <ul aria-label="Conversations" className={styles.rows}>
        {rows.map((conversation) => {
          const current = conversation.id === currentId;
          const name = conversation.otherStudent.name;
          return (
            <li key={conversation.id}>
              <Link
                href={`/messages/${conversation.id}`}
                aria-current={current ? "page" : undefined}
                className={`${styles.row} ${current ? styles.rowOn : ""}`}
              >
                <span aria-hidden="true" className={styles.avatar} style={{ background: avatarTint(conversation.otherStudent.id) }}>
                  {avatarInitial(name)}
                </span>
                <span className={styles.rowText}>
                  <span className={`${styles.rowName} ${conversation.unread ? styles.unreadText : ""}`} dir="auto">
                    {name}
                  </span>
                  <span className={`${styles.rowPreview} ${conversation.unread ? styles.unreadText : ""}`} dir="auto">
                    {conversation.unread ? <span className="sr-only">{unreadMessagesText(conversation.unreadCount)}: </span> : null}
                    {messagePreview(conversation.lastMessagePreview)}
                  </span>
                </span>
                <span className={styles.rowSide}>
                  <time dateTime={conversation.lastMessageAt}>{formatListTime(conversation.lastMessageAt, nowDate)}</time>
                  {conversation.unread ? <span aria-hidden="true" className={styles.badge}>{countBadge(conversation.unreadCount)}</span> : null}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
