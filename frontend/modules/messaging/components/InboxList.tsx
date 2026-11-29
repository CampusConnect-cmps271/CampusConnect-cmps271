import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { formatListTime } from "@/lib/campus-time";
import { countBadge, initialOf, messagePreview, unreadMessagesText } from "../format";
import type { ConversationSummary } from "../types";
import { AVATAR, CARD, FOCUS_INSET, PRIMARY_BUTTON, SECONDARY_BUTTON } from "./styles";

type InboxListProps = {
  conversations: ConversationSummary[];
  /** When the page was rendered; "Yesterday" counts from here. */
  now: Date;
};

/**
 * The inbox: one row per conversation, newest first. An unread one is bold,
 * shows how many messages are unread on a badge, and starts its preview with
 * "2 unread messages" for screen readers.
 */
export function InboxList({ conversations, now }: InboxListProps) {
  if (conversations.length === 0) return <InboxEmpty />;

  return (
    <ul aria-label="Conversations" className={`divide-y divide-[var(--border)] ${CARD}`}>
      {conversations.map((conversation) => {
        const { unread, unreadCount, otherStudent } = conversation;
        return (
          <li key={conversation.id}>
            <Link
              href={`/messages/${conversation.id}`}
              className={`flex min-h-16 items-center gap-3 px-4 py-3 text-[var(--ink)] transition-colors duration-150 hover:bg-[var(--maroon-50)] focus-visible:bg-[var(--maroon-50)] ${FOCUS_INSET}`}
            >
              <span aria-hidden="true" className={AVATAR}>
                {initialOf(otherStudent.name)}
              </span>

              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex items-baseline justify-between gap-3">
                  <span className={`truncate ${unread ? "font-bold" : "font-medium"}`}>{otherStudent.name}</span>
                  <time
                    dateTime={conversation.lastMessageAt}
                    className={`shrink-0 text-xs tabular-nums ${unread ? "font-semibold text-[var(--maroon)]" : "text-[var(--ink-soft)]"}`}
                  >
                    {formatListTime(conversation.lastMessageAt, now)}
                  </time>
                </span>

                <span className="flex items-center gap-2">
                  <span className={`min-w-0 flex-1 truncate text-sm ${unread ? "font-semibold text-[var(--ink)]" : "text-[var(--ink-soft)]"}`}>
                    {unread ? <span className="sr-only">{unreadMessagesText(Math.max(1, unreadCount))}: </span> : null}
                    {messagePreview(conversation.lastMessagePreview)}
                  </span>
                  {unread ? (
                    <span
                      aria-hidden="true"
                      className="min-w-5 shrink-0 rounded-full bg-[var(--maroon)] px-1.5 text-center text-xs font-semibold leading-5 text-white tabular-nums"
                    >
                      {countBadge(Math.max(1, unreadCount))}
                    </span>
                  ) : null}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** No conversations yet: where to start one. */
function InboxEmpty() {
  return (
    <div className={`flex flex-col items-center gap-3 px-6 py-10 text-center ${CARD}`}>
      <MessageCircle aria-hidden="true" className="size-8 text-[var(--maroon)]" />
      <p className="font-semibold">No conversations yet.</p>
      <p className="text-sm text-[var(--ink-soft)]">Start one from a student&apos;s profile, a post or a SkillSwap offer.</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Link href="/home" className={PRIMARY_BUTTON}>
          Browse the feed
        </Link>
        <Link href="/skillswap" className={SECONDARY_BUTTON}>
          Open SkillSwap
        </Link>
      </div>
    </div>
  );
}
