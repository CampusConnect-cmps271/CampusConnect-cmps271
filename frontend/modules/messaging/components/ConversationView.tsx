"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { SendHorizontal } from "lucide-react";
import { formatClock, formatDayLabel } from "@/lib/campus-time";
import { createClient } from "@/lib/supabase/client";
import { loadEarlierMessages, markConversationRead, sendMessage } from "../actions";
import { MESSAGES_READ_EVENT } from "../events";
import { byCampusDay, messagePreview } from "../format";
import { mergeMessages, toMessage } from "../messages";
import { MESSAGE_MAX_LENGTH, messageBodySchema } from "../schema";
import type { Message } from "../types";
import { FOCUS, FOCUS_INSET, PRIMARY_BUTTON } from "./styles";

type ConversationViewProps = {
  conversationId: string;
  currentUserId: string;
  otherStudentName: string;
  /** The latest messages, oldest to newest. */
  initialMessages: Message[];
  initialHasEarlier: boolean;
  lastReadAt: string | null;
  /** When the page was rendered (ISO); "Today" and "Yesterday" count from here. */
  renderedAt: string;
};

/** A message shown before the server has saved it. */
type PendingMessage = { key: string; body: string };

/** Why the last send failed, and whether trying again may work. */
type SendError = { text: string; retry: boolean };

const SEND_FAILED = "Couldn't send.";
const LOAD_FAILED = "We couldn't load earlier messages. Please try again.";

/** How close to the bottom still counts as "following" the conversation. */
const FOLLOW_THRESHOLD_PX = 80;

/** The character count appears only near the limit, as on the comment box. */
const COUNT_FROM = MESSAGE_MAX_LENGTH - 200;

const SMALL_BUTTON = `inline-flex min-h-11 items-center rounded-md px-3 text-sm font-semibold underline-offset-2 hover:underline ${FOCUS}`;

/**
 * An open conversation: its messages by day, live updates through Realtime,
 * and the send box. Message text is rendered as plain text only. New
 * messages from the other student are said by a polite live region; focus
 * never moves.
 */
export function ConversationView({
  conversationId,
  currentUserId,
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
  const [sendError, setSendError] = useState<SendError | null>(null);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [earlierError, setEarlierError] = useState("");
  const [readFailed, setReadFailed] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const boxRef = useRef<HTMLTextAreaElement>(null);

  const announceArrived = (arrived: readonly Message[]) => {
    const theirs = arrived.filter((message) => message.senderId !== currentUserId);
    if (theirs.length === 1) setAnnouncement(`${otherStudentName}: ${messagePreview(theirs[0].body)}`);
    else if (theirs.length > 1) setAnnouncement(`${theirs.length} new messages from ${otherStudentName}`);
  };

  // A refresh re-renders the page with the latest messages from the server.
  // Fold them in rather than replacing what is on screen, and say what arrived.
  const [serverMessages, setServerMessages] = useState(initialMessages);
  if (serverMessages !== initialMessages) {
    setServerMessages(initialMessages);
    const known = new Set(messages.map((message) => message.id));
    announceArrived(initialMessages.filter((message) => !known.has(message.id)));
    setMessages((current) => mergeMessages(current, initialMessages));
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
  }, [conversationId, currentUserId, otherStudentName, router]);

  // Opening the thread marks it read, and so does a new message from the
  // other student while the thread is open and the tab is visible. A failure
  // says so, with Try again.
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
  const listRef = useRef<HTMLDivElement>(null);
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
    if (sending) return;

    const typed = draft;
    const parsed = messageBodySchema.safeParse(typed);
    if (!parsed.success) {
      setSendError({ text: parsed.error.issues[0]?.message ?? SEND_FAILED, retry: false });
      return;
    }

    const key = crypto.randomUUID();
    setSendError(null);
    setSending(true);
    followRef.current = true;
    setPending((current) => [...current, { key, body: parsed.data }]);
    setDraft("");

    // Put the text back if it failed, unless something new was typed.
    const restoreDraft = () => setDraft((current) => (current === "" ? typed : current));

    try {
      const result = await sendMessage(conversationId, parsed.data);

      if ("error" in result) {
        setSendError({ text: result.error, retry: result.retry === true });
        restoreDraft();
      } else {
        setMessages((current) => mergeMessages(current, [result.message]));
      }
    } catch {
      setSendError({ text: SEND_FAILED, retry: true });
      restoreDraft();
    } finally {
      setPending((current) => current.filter((message) => message.key !== key));
      setSending(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (canSend) void send();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter or Ctrl/Cmd+Enter sends; Shift+Enter (and Enter while composing text) adds a line.
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (canSend) void send();
  }

  const now = new Date(renderedAt);
  const days = byCampusDay(messages);
  const describedBy = ["message-hint", showCount ? "message-count" : "", sendError ? "message-error" : ""].filter(Boolean).join(" ");

  return (
    <div className="flex flex-col">
      {/* Messages from the other student, said once as they arrive. */}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {readFailed ? (
        <p role="alert" className="flex flex-wrap items-center gap-x-2 border-b border-[var(--border)] bg-[var(--danger-50)] px-4 py-1 text-sm text-[var(--danger)]">
          Couldn&apos;t mark this conversation as read.
          <button type="button" onClick={() => retryReadRef.current()} className={`${SMALL_BUTTON} text-[var(--danger)]`}>
            Try again
          </button>
        </p>
      ) : null}

      {hasEarlier ? (
        <div className="flex flex-col items-center gap-1 border-b border-[var(--border)] px-4 py-1">
          <button type="button" onClick={loadEarlier} disabled={loadingEarlier} className={`${SMALL_BUTTON} text-[var(--maroon)] disabled:opacity-60`}>
            {loadingEarlier ? "Loading…" : "Load earlier"}
          </button>
          {earlierError ? (
            <p role="alert" className="text-xs text-[var(--danger)]">
              {earlierError}
            </p>
          ) : null}
        </div>
      ) : null}

      <div
        ref={listRef}
        onScroll={handleScroll}
        role="log"
        // New messages are said by the live region above, once each; this
        // log stays quiet so that loading earlier ones is not read out.
        aria-live="off"
        aria-label={`Messages with ${otherStudentName}`}
        tabIndex={0}
        className={`h-[60vh] min-h-64 overflow-y-auto bg-[var(--maroon-50)]/40 px-3 py-4 sm:px-4 ${FOCUS_INSET}`}
      >
        <ol className="flex flex-col gap-2">
          {messages.length === 0 && pending.length === 0 ? (
            <li className="mx-auto my-16 text-center text-sm text-[var(--ink-soft)]">
              No messages yet. Say hello to {otherStudentName}!
            </li>
          ) : null}

          {days.map((day) => (
            <DayGroup key={day.day} label={formatDayLabel(day.messages[0].createdAt, now)} day={day.day}>
              {day.messages.map((message) => (
                <MessageItem
                  key={message.id}
                  mine={message.senderId === currentUserId}
                  senderName={otherStudentName}
                  body={message.body}
                  footer={<time dateTime={message.createdAt}>{formatClock(message.createdAt)}</time>}
                />
              ))}
            </DayGroup>
          ))}

          {pending.map((message) => (
            <MessageItem key={message.key} mine pending senderName={otherStudentName} body={message.body} footer="Sending…" />
          ))}
        </ol>
      </div>

      <form
        onSubmit={handleSubmit}
        aria-label="Send a message"
        aria-busy={sending || undefined}
        className="flex flex-col gap-2 border-t border-[var(--border)] p-3 sm:p-4"
      >
        <label htmlFor="message-body" className="text-sm font-semibold text-[var(--ink)]">
          Message {otherStudentName}
        </label>
        <textarea
          ref={boxRef}
          id="message-body"
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            if (sendError && !sendError.retry) setSendError(null);
          }}
          onKeyDown={handleKeyDown}
          rows={3}
          placeholder="Write a message…"
          aria-describedby={describedBy}
          aria-invalid={tooLong || undefined}
          className="w-full resize-y rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-soft)] focus:border-[var(--maroon)] focus:outline-none focus:ring-2 focus:ring-[var(--maroon-200)]"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p id="message-hint" className="text-xs text-[var(--ink-soft)]">
            Enter or Ctrl+Enter sends. Shift+Enter adds a line.
          </p>

          <div className="ml-auto flex items-center gap-3">
            {showCount ? (
              <p
                id="message-count"
                className={`text-xs tabular-nums ${tooLong ? "font-semibold text-[var(--danger)]" : "text-[var(--ink-soft)]"}`}
              >
                {trimmedLength}/{MESSAGE_MAX_LENGTH}
                {tooLong ? <span className="sr-only"> characters, too long</span> : null}
              </p>
            ) : null}

            <button type="submit" disabled={!canSend} className={PRIMARY_BUTTON}>
              <SendHorizontal aria-hidden="true" className="size-4" />
              {sending ? "Sending…" : "Send"}
            </button>
          </div>
        </div>

        {sendError ? (
          <p id="message-error" role="alert" className="flex flex-wrap items-center gap-x-2 text-sm text-[var(--danger)]">
            {sendError.text}
            {sendError.retry ? (
              <button
                type="button"
                onClick={() => {
                  boxRef.current?.focus();
                  if (canSend) void send();
                }}
                className={`${SMALL_BUTTON} px-1 text-[var(--danger)]`}
              >
                Try again
              </button>
            ) : null}
          </p>
        ) : null}
      </form>
    </div>
  );
}

/** One Beirut day of the thread: its separator, then its messages. */
function DayGroup({ label, day, children }: { label: string; day: string; children: ReactNode }) {
  return (
    <>
      <li className="my-2 flex items-center gap-3 text-xs font-semibold text-[var(--ink-soft)]">
        <span aria-hidden="true" className="h-px flex-1 bg-[var(--border)]" />
        <time dateTime={day}>{label}</time>
        <span aria-hidden="true" className="h-px flex-1 bg-[var(--border)]" />
      </li>
      {children}
    </>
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
    <li
      className={`flex max-w-[min(85%,36rem)] flex-col gap-0.5 ${mine ? "items-end self-end" : "items-start self-start"} ${pending ? "opacity-70" : ""}`}
    >
      <p
        className={`whitespace-pre-wrap px-3.5 py-2 text-sm leading-relaxed [overflow-wrap:anywhere] ${
          mine
            ? "rounded-2xl rounded-br-md bg-[var(--maroon)] text-white"
            : "rounded-2xl rounded-bl-md border border-[var(--border)] bg-white text-[var(--ink)]"
        }`}
      >
        <span className="sr-only">{mine ? "You" : senderName}: </span>
        {body}
      </p>
      <span className="px-1 text-[11px] tabular-nums text-[var(--ink-soft)]">{footer}</span>
    </li>
  );
}
