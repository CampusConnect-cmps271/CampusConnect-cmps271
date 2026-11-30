"use client";

import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { BackLink } from "@/modules/navigation/client";
import { unreadText } from "../format";
import { InboxLiveRefresh } from "./InboxLiveRefresh";
import styles from "../messages.module.css";

type MessagesShellProps = {
  hasConversations: boolean;
  /** How many conversations hold unread messages. */
  unreadConversations?: number;
  /** The conversation list, rendered by the layout once for every page here. */
  list: ReactNode;
  /** The open thread, or the "choose a conversation" pane. */
  children: ReactNode;
};

/**
 * The Messages frame. With nothing to show it is the empty welcome; otherwise
 * the list sits beside the thread. On a phone only one of the two shows: the
 * list on /messages, the thread on /messages/[id].
 */
export function MessagesShell({ hasConversations, unreadConversations = 0, list, children }: MessagesShellProps) {
  // The inbox page sits in the "(inbox)" route group, which is not a conversation.
  const segment = useSelectedLayoutSegment();
  const onThread = segment !== null && !segment.startsWith("(");
  const empty = !hasConversations && !onThread;

  return (
    <div className={styles.root} data-warm-page data-messages-page data-back-bubble {...(onThread ? { "data-thread-view": "" } : {})}>
      <main id="main-content" className={styles.page}>
        <BackLink href="/home" aria-label="Back to home" title="Back to home" className={styles.backBubble}>
          <ArrowLeft size={20} strokeWidth={1.8} aria-hidden="true" />
        </BackLink>

        {/* On a thread the person is the page heading, so "Messages" is only the section name. */}
        {onThread ? (
          <p className={styles.title}>Messages</p>
        ) : (
          <h1 className={`${styles.title} ${empty ? styles.titleSmall : ""}`}>Messages</h1>
        )}
        {!onThread && unreadConversations > 0 ? (
          <p aria-live="polite" className="sr-only">
            {unreadText(unreadConversations)}
          </p>
        ) : null}

        {empty ? (
          <section className={styles.empty}>
            <div aria-hidden="true" className={styles.demo}>
              <div className={styles.demoThem}>Hi there!</div>
              <div className={styles.demoMe}>
                <span />
                <span />
                <span />
              </div>
            </div>
            <h2 className={styles.emptyTitle}>
              Say hi to <span className={styles.accent}>someone</span>
            </h2>
            <p className={styles.emptyText}>Open a post, tap the author&apos;s name, then choose Message. Your chats will show up here.</p>
            <Link href="/home" className={styles.cta}>
              Browse the feed
            </Link>
          </section>
        ) : (
          <div className={`${styles.inbox} ${onThread ? styles.viewThread : styles.viewList}`}>
            {list}
            <div className={styles.threadSlot}>{children}</div>
          </div>
        )}

        {/* The thread keeps its own live feed; the inbox refresh is only for the list page. */}
        {!onThread ? <InboxLiveRefresh /> : null}
      </main>
    </div>
  );
}
