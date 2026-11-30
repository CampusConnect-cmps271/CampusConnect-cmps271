"use client";

import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { ArrowUp } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { decideKey } from "@/modules/campus-assistant/client";
import { loadEarlierMessages, markConversationRead, sendMessage } from "../actions";
import { MESSAGES_READ_EVENT, MESSAGE_ACTIVITY_EVENT, type MessageActivity } from "../events";
import { formatClock, formatDayLabel } from "@/lib/campus-time";
import { byCampusDay, messagePreview } from "../format";
import { mergeMessages, toMessage } from "../messages";
import { MESSAGE_MAX_LENGTH, messageBodySchema } from "../schema";
import type { Message } from "../types";
import styles from "../messages.module.css";

type ConversationViewProps = {
  conversationId: string;
  currentUserId: string;
  otherStudentId: string;
  otherStudentName: string;
  /** The latest messages, oldest to newest. */
  initialMessages: Message[];
  initialHasEarlier: boolean;
  lastReadAt: string | null;
  /** When the page was rendered (ISO); "Yesterday" counts from here. */
  renderedAt: string;
};

/** A message shown before the server has saved it. */
type PendingMessage = { key: string; body: string };

const SEND_FAILED = "Couldn't send.";

/** The character count appears only near the limit, as on the comment box. */
const COUNT_FROM = MESSAGE_MAX_LENGTH - 200;
const LOAD_FAILED = "We couldn't load earlier messages. Please try again.";

/** How close to the bottom still counts as "following" the conversation. */
const FOLLOW_THRESHOLD_PX = 80;

/**
 * An open conversation: its messages, live updates through Realtime, and the
 * send box. Message text is rendered as plain text only.
 */
export function ConversationView({
  conversationId,
  currentUserId,
  otherStudentId,
  otherStudentName,
  initialMessages,
  initialHasEarlier,
  lastReadAt,
  renderedAt,
}: ConversationViewProps) {
  const router = useRouter();
  const [messages, setMessages] = useState(initialMessages);
  const [hasEarlier, setHasEarlier] = useState(initialHasEarlier);
  const [pending, setPending] = useState<PendingMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  // The last send failed (as opposed to the text being empty or too long), so Retry makes sense.
  const [sendFailed, setSendFailed] = useState(false);
  // Marking the conversation read failed; it says so, with Try again.
  const [readFailed, setReadFailed] = useState(false);
  // Said once by a polite live region when the other student writes; focus never moves.
  const [announcement, setAnnouncement] = useState("");
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [earlierError, setEarlierError] = useState("");
  const sendingRef = useRef(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // A refresh re-renders the page with the latest messages from the server.
  // Fold them in rather than replacing what is on screen.
  const [serverMessages, setServerMessages] = useState(initialMessages);
  if (serverMessages !== initialMessages) {
    setServerMessages(initialMessages);
    const known = new Set(messages.map((message) => message.id));
    const arrived = initialMessages.filter((message) => !known.has(message.id) && message.senderId !== currentUserId);
    if (arrived.length === 1) setAnnouncement(`${otherStudentName}: ${messagePreview(arrived[0].body)}`);
    else if (arrived.length > 1) setAnnouncement(`${arrived.length} new messages from ${otherStudentName}`);
    setMessages((current) => mergeMessages(current, initialMessages));
  }

  /** Tells the list beside the thread about a message, so its row follows without a request. */
  function announce(message: Message) {
    const detail: MessageActivity = {
      conversationId,
      otherStudent: { id: otherStudentId, name: otherStudentName },
      body: message.body,
      createdAt: message.createdAt,
      mine: message.senderId === currentUserId,
    };
    window.dispatchEvent(new CustomEvent(MESSAGE_ACTIVITY_EVENT, { detail }));
  }

  // Live messages. Postgres Changes checks the messages RLS policy for each
  // subscriber, so only the two participants receive a row.
  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;

    // A fresh topic per mount: the client reuses a channel with the same
    // name, and the previous one may still be closing.
    const channel = supabase
      .channel(`conversation:${conversationId}:${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const message = toMessage(payload.new);
          if (message?.conversationId !== conversationId) return;
          setMessages((current) => mergeMessages(current, [message]));
          if (message.senderId !== currentUserId) {
            setAnnouncement(`${otherStudentName}: ${messagePreview(message.body)}`);
          }
          announce(message);
        },
      );

    void supabase.realtime.setAuth().then(() => {
      if (cancelled) return;
      channel.subscribe((status) => {
        // Catch up on anything sent before the channel was (re)connected.
        if (status === "SUBSCRIBED" && !cancelled) router.refresh();
      });
    });

    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
    };
    // `announce` only reads props that stay the same for this conversation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, router]);

  // Opening the thread marks it read, and so does a new message from the
  // other student while the thread is open and the tab is visible.
  const newestFromOther = messages.findLast(
    (message) => message.senderId !== currentUserId,
  );
  const markedRef = useRef<string | null>(null);
  const retryReadRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (!newestFromOther) return;
    const { id, createdAt } = newestFromOther;

    const alreadyRead =
      lastReadAt !== null &&
      (lastReadAt === createdAt || Date.parse(createdAt) < Date.parse(lastReadAt));
    if (alreadyRead) markedRef.current = id;

    function markRead() {
      if (markedRef.current === id || document.visibilityState !== "visible") return;
      markedRef.current = id;

      const failed = () => {
        // Leave it unread; Try again, the next message or the next visit marks it.
        markedRef.current = null;
        setReadFailed(true);
      };

      void markConversationRead(conversationId, createdAt).then((result) => {
        if (!result.ok) return failed();
        setReadFailed(false);
        window.dispatchEvent(new Event(MESSAGES_READ_EVENT));
      }, failed);
    }

    retryReadRef.current = markRead;

    markRead();
    document.addEventListener("visibilitychange", markRead);
    return () => document.removeEventListener("visibilitychange", markRead);
  }, [conversationId, lastReadAt, newestFromOther]);

  // Scrolling: start at the newest message, follow new ones while the reader
  // is at the bottom, and keep the view still when earlier ones are added.
  const listRef = useRef<HTMLOListElement>(null);
  const followRef = useRef(true);
  const prependRef = useRef<{ height: number; top: number } | null>(null);

  function handleScroll() {
    const list = listRef.current;
    if (!list) return;
    followRef.current =
      list.scrollHeight - list.scrollTop - list.clientHeight < FOLLOW_THRESHOLD_PX;
  }

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;

    if (prependRef.current) {
      list.scrollTop = list.scrollHeight - prependRef.current.height + prependRef.current.top;
      prependRef.current = null;
    } else if (followRef.current) {
      list.scrollTop = list.scrollHeight;
    }
  }, [messages, pending]);

  // The box grows with what is typed, up to a limit.
  useEffect(() => {
    const box = inputRef.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight, 120)}px`;
  }, [draft]);

  async function loadEarlier() {
    const oldest = messages[0];
    if (!oldest || loadingEarlier) return;

    setLoadingEarlier(true);
    setEarlierError("");

    try {
      const result = await loadEarlierMessages(conversationId, {
        createdAt: oldest.createdAt,
        id: oldest.id,
      });

      if ("error" in result) {
        setEarlierError(result.error);
        return;
      }

      const list = listRef.current;
      if (list && result.messages.length > 0) {
        prependRef.current = { height: list.scrollHeight, top: list.scrollTop };
      }
      setMessages((current) => mergeMessages(current, result.messages));
      setHasEarlier(result.hasEarlier);
    } catch {
      setEarlierError(LOAD_FAILED);
    } finally {
      setLoadingEarlier(false);
    }
  }

  const trimmedLength = draft.trim().length;
  const tooLong = trimmedLength > MESSAGE_MAX_LENGTH;
  const showCount = trimmedLength >= COUNT_FROM;
  const canSend = !sending && trimmedLength > 0 && !tooLong;

  async function send() {
    // The ref closes the gap before `sending` renders, so a quick second press cannot send twice.
    if (sendingRef.current) return;

    const typed = draft;
    const parsed = messageBodySchema.safeParse(typed);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? SEND_FAILED);
      setSendFailed(false);
      return;
    }

    sendingRef.current = true;
    const key = crypto.randomUUID();
    setError("");
    setSendFailed(false);
    setSending(true);
    followRef.current = true;
    setPending((current) => [...current, { key, body: parsed.data }]);
    setDraft("");

    // Put the text back if it failed, unless something new was typed.
    const restoreDraft = () => setDraft((current) => (current === "" ? typed : current));

    try {
      const result = await sendMessage(conversationId, parsed.data);

      if ("error" in result) {
        setError(result.error);
        setSendFailed(result.retry === true);
        restoreDraft();
      } else {
        setMessages((current) => mergeMessages(current, [result.message]));
        announce(result.message);
      }
    } catch {
      setError(SEND_FAILED);
      setSendFailed(true);
      restoreDraft();
    } finally {
      setPending((current) => current.filter((message) => message.key !== key));
      setSending(false);
      sendingRef.current = false;
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (canSend) void send();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter sends; Shift+Enter, and Enter while composing text, leave the box alone.
    const decision = decideKey(
      { key: event.key, shiftKey: event.shiftKey, isComposing: event.nativeEvent.isComposing, keyCode: event.keyCode },
      canSend,
    );
    if (decision.preventDefault) event.preventDefault();
    if (decision.send) void send();
  }

  return (
    <div className={styles.view}>
      {/* Messages from the other student, said once as they arrive. */}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {readFailed ? (
        <div role="alert" className={styles.sendError}>
          <p>Couldn&apos;t mark this conversation as read.</p>
          <button type="button" onClick={() => retryReadRef.current()} className={`${styles.retry} ${styles.btn}`}>
            Try again
          </button>
        </div>
      ) : null}

      {hasEarlier ? (
        <div className={styles.earlier}>
          <button type="button" onClick={loadEarlier} disabled={loadingEarlier} className={`${styles.earlierButton} ${styles.btn}`}>
            {loadingEarlier ? "Loading…" : "Load earlier"}
          </button>
          {earlierError ? (
            <p role="alert" className="text-xs text-[#B42318]">
              {earlierError}
            </p>
          ) : null}
        </div>
      ) : null}

      <ol
        ref={listRef}
        onScroll={handleScroll}
        role="log"
        aria-live="polite"
        aria-label={`Messages with ${otherStudentName}`}
        tabIndex={0}
        className={styles.log}
      >
        {messages.length === 0 && pending.length === 0 ? (
          <li className={styles.noMessages}>No messages yet. Say hello to {otherStudentName}!</li>
        ) : null}

        {byCampusDay(messages).map((group) => (
          <Fragment key={group.day}>
            <li className={styles.day}>
              <span>{formatDayLabel(group.messages[0].createdAt, new Date(renderedAt))}</span>
            </li>
            {group.messages.map((message) => (
              <MessageItem
                key={message.id}
                mine={message.senderId === currentUserId}
                senderName={otherStudentName}
                body={message.body}
                footer={<time dateTime={message.createdAt}>{formatClock(message.createdAt)}</time>}
              />
            ))}
          </Fragment>
        ))}

        {pending.map((message) => (
          <MessageItem key={message.key} mine pending senderName={otherStudentName} body={message.body} footer="Sending…" />
        ))}
      </ol>

      <form onSubmit={handleSubmit} aria-label="Send a message" className={styles.composerWrap}>
        <div className={styles.composer}>
          <label htmlFor="message-body" className="sr-only">
            Message {otherStudentName}
          </label>
          <textarea
            id="message-body"
            ref={inputRef}
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              if (error) setError("");
            }}
            onKeyDown={handleKeyDown}
            rows={1}
            dir="auto"
            placeholder="Write a message"
            aria-describedby={showCount ? "message-count" : undefined}
            aria-invalid={tooLong || undefined}
            className={styles.input}
          />
          <button type="submit" disabled={!canSend} aria-label={sending ? "Sending…" : "Send message"} title="Send" className={`${styles.send} ${styles.btn}`}>
            <ArrowUp size={20} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        {showCount ? (
          <p id="message-count" className={`${styles.count} ${tooLong ? styles.countOver : ""}`}>
            {trimmedLength}/{MESSAGE_MAX_LENGTH}
            {tooLong ? <span className="sr-only"> characters, too long</span> : null}
          </p>
        ) : null}

        {error ? (
          <div role="alert" className={styles.sendError}>
            <p>{error}</p>
            {sendFailed ? (
              <button type="button" onClick={() => void send()} disabled={!canSend} className={`${styles.retry} ${styles.btn}`}>
                Try again
              </button>
            ) : null}
          </div>
        ) : null}
      </form>
    </div>
  );
}

type MessageItemProps = {
  mine: boolean;
  pending?: boolean;
  senderName: string;
  body: string;
  footer: ReactNode;
};

function MessageItem({ mine, pending = false, senderName, body, footer }: MessageItemProps) {
  return (
    <li className={`${styles.item} ${mine ? styles.itemMine : styles.itemTheirs} ${pending ? styles.itemPending : ""}`}>
      <p dir="auto" className={`${styles.bubble} ${mine ? styles.bubbleMine : ""}`}>
        <span className="sr-only">{mine ? "You" : senderName}: </span>
        {body}
      </p>
      <span className={styles.stamp}>{footer}</span>
    </li>
  );
}
