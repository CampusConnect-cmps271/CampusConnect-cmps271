"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent } from "react";
import { ArrowUp, ArrowUpRight, Square } from "lucide-react";
import { citationSourceText } from "../citation-text";
import { decideKey, splitBilingual } from "../composer";
import {
  HISTORY_ANSWER_MAX_LENGTH,
  HISTORY_MAX_TURNS,
  isCitableUrl,
  QUESTION_MAX_LENGTH,
  QUESTION_MIN_LENGTH,
  type AssistantAnswer,
} from "../schema";
import styles from "./assistant.module.css";

const GENERIC_ERROR = "Something went wrong. Your question is still here; please try again.";
const STOPPED = "Stopped. Your question is still here; send it again whenever you like.";
const TIMEOUT_ERROR = "The assistant took too long to answer. Your question is still here; please try again.";

/** Longer than the server's own limit, so this only fires when the request is truly stuck. */
const REQUEST_TIMEOUT_MS = 45_000;
const AUB_WEBSITE = "https://www.aub.edu.lb";

/** The conversation is kept for this browser tab only, capped, and per signed-in student. */
const STORAGE_KEY = "campus-assistant-conversation";
const MAX_SAVED_TURNS = 20;

/** The cards on the welcome screen. Each sends its question when clicked. */
const SUGGESTIONS = [
  { tag: "Records", text: "How can I request a transcript?", bg: "#E3EEFB", fg: "#174A80" },
  { tag: "Deadlines", text: "When is the course drop deadline?", bg: "#FFEBD2", fg: "#87470A" },
  { tag: "Courses", text: "What are the prerequisites for CMPS 240?", bg: "#DDF1EF", fg: "#0F5C57" },
  { tag: "Fees", text: "Where can I find tuition fees?", bg: "#F9E0E8", fg: "#7A1E36" },
] as const;

type Turn = { question: string; answer: AssistantAnswer };

/** Reads the endpoint's reply; anything off-shape is treated as a failure. */
function readAnswer(body: unknown): AssistantAnswer | null {
  const value = body as Partial<AssistantAnswer> | null;
  if (!value || typeof value.answer !== "string" || value.answer.trim() === "" || !Array.isArray(value.citations)) return null;
  return {
    answer: value.answer,
    insufficient_evidence: value.insufficient_evidence === true,
    // Defence in depth: the server only cites stored official pages, but a link
    // is only rendered if it is one.
    citations: value.citations.filter((citation) => citation && isCitableUrl(citation.url)),
  };
}

const listeners = new Set<() => void>();
const memory = new Map<string, string>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

function readSaved(key: string): string {
  const cached = memory.get(key);
  if (cached !== undefined) return cached;
  try {
    return sessionStorage.getItem(key) ?? "[]";
  } catch {
    return "[]";
  }
}

function saveTurns(key: string, turns: Turn[]) {
  const saved = JSON.stringify(turns);
  memory.set(key, saved);
  try {
    sessionStorage.setItem(key, saved);
  } catch {
    // Storage can be unavailable; the conversation then lasts until the page reloads.
  }
  listeners.forEach((listener) => listener());
}

/** The saved conversation, re-checked like a server reply since storage can be edited. Only the latest 20 turns show. */
function parseTurns(saved: string): Turn[] {
  try {
    const items: unknown = JSON.parse(saved);
    if (!Array.isArray(items)) return [];
    return items.slice(-MAX_SAVED_TURNS).flatMap((item: { question?: unknown; answer?: unknown }) => {
      const answer = readAnswer(item?.answer);
      return typeof item?.question === "string" && answer ? [{ question: item.question, answer }] : [];
    });
  } catch {
    return [];
  }
}

/** The assistant: a welcome with suggested questions, then a conversation with sources. */
export function AssistantPanel({ userId }: { userId: string }) {
  const storageKey = `${STORAGE_KEY}:${userId}`;
  const [question, setQuestion] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The question that failed, so Retry asks it again whatever is in the box now.
  const [failedQuestion, setFailedQuestion] = useState<string | null>(null);
  // Kept in this tab's session storage; the server render sees an empty conversation.
  const saved = useSyncExternalStore(subscribe, () => readSaved(storageKey), () => "[]");
  const turns = useMemo(() => parseTurns(saved), [saved]);
  const [asked, setAsked] = useState<string | null>(null);
  const sending = useRef(false);
  // The request in flight, so Stop can cancel the wait; `stopped` tells a Stop from a timeout.
  const abortRef = useRef<AbortController | null>(null);
  const stopped = useRef(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  // The newest message comes into view.
  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: "end", behavior: "smooth" });
  }, [turns.length, pending]);

  // The box grows with what is typed, up to a limit.
  useEffect(() => {
    const box = inputRef.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight, 140)}px`;
  }, [question]);

  const trimmed = question.trim();
  const canSend = !pending && trimmed.length >= QUESTION_MIN_LENGTH;
  const chatting = turns.length > 0 || pending;

  async function ask(text: string) {
    const value = text.trim();
    // `sending` closes the gap before `pending` renders, so a quick second press cannot send twice.
    if (sending.current || value.length < QUESTION_MIN_LENGTH) return;
    sending.current = true;

    setPending(true);
    setAsked(value);
    setError(null);
    setFailedQuestion(null);
    const controller = new AbortController();
    abortRef.current = controller;
    stopped.current = false;
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch("/api/campus-assistant", {
        method: "POST",
        signal: controller.signal,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          question: value,
          history: turns.slice(-HISTORY_MAX_TURNS).map((turn) => ({
            question: turn.question,
            answer: turn.answer.answer.slice(0, HISTORY_ANSWER_MAX_LENGTH),
          })),
        }),
      });
      const body: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        const message = (body as { message?: unknown } | null)?.message;
        setError(typeof message === "string" ? message : GENERIC_ERROR);
        setFailedQuestion(value);
        return;
      }
      const answer = readAnswer(body);
      if (!answer) {
        setError(GENERIC_ERROR);
        setFailedQuestion(value);
        return;
      }
      saveTurns(storageKey, [...turns, { question: value, answer }].slice(-MAX_SAVED_TURNS));
      // Only the question that was asked clears the box: a card, or a follow-up typed while waiting, stays.
      setQuestion((current) => (current.trim() === value ? "" : current));
    } catch (caught) {
      const aborted = caught instanceof DOMException && caught.name === "AbortError";
      setError(aborted ? (stopped.current ? STOPPED : TIMEOUT_ERROR) : GENERIC_ERROR);
      setFailedQuestion(value);
    } finally {
      clearTimeout(timer);
      abortRef.current = null;
      sending.current = false;
      setPending(false);
      setAsked(null);
      // The Ask button disables while waiting, which drops focus to the page;
      // put it back in the box so a keyboard user can carry on.
      if (document.activeElement === document.body || document.activeElement === null) {
        inputRef.current?.focus({ preventScroll: true });
      }
    }
  }

  function submit(event?: FormEvent) {
    event?.preventDefault();
    void ask(question);
  }

  /** Cancels the wait. The question stays in the box; an answer the server already accepted is not recalled. */
  function stop() {
    stopped.current = true;
    abortRef.current?.abort();
  }

  function clearConversation() {
    setError(null);
    setFailedQuestion(null);
    saveTurns(storageKey, []);
    // The composer moves from the dock to the welcome, so focus it once that has rendered.
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    const decision = decideKey(
      { key: event.key, shiftKey: event.shiftKey, isComposing: event.nativeEvent.isComposing, keyCode: event.keyCode },
      canSend,
    );
    if (decision.preventDefault) event.preventDefault();
    if (decision.send) void ask(question);
  }

  const composer = (
    <div className={`${styles.dock} ${chatting ? styles.dockSticky : ""}`}>
      <form onSubmit={submit} className={`${styles.composer} ${chatting ? "" : styles.composerBig}`}>
        <label htmlFor="assistant-question" className="sr-only">
          Ask a question about AUB
        </label>
        <textarea
          id="assistant-question"
          ref={inputRef}
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          onKeyDown={onKeyDown}
          maxLength={QUESTION_MAX_LENGTH}
          rows={1}
          dir="auto"
          placeholder={chatting ? "Ask a follow-up" : "Ask a question about AUB"}
          className={styles.input}
        />
        {pending ? (
          <button type="button" onClick={stop} aria-label="Stop" title="Stop" className={`${styles.send} ${styles.btn}`}>
            <Square size={16} strokeWidth={2} fill="currentColor" aria-hidden="true" />
          </button>
        ) : (
          <button type="submit" disabled={!canSend} aria-label="Send question" title="Send" className={`${styles.send} ${styles.btn}`}>
            <ArrowUp size={20} strokeWidth={2} aria-hidden="true" />
          </button>
        )}
      </form>
      <div className={styles.meta}>
        <span className={styles.counter}>
          {question.length}/{QUESTION_MAX_LENGTH}
        </span>
      </div>
    </div>
  );

  const errorCard = error ? (
    <div role="alert" className={styles.error}>
      <p>{error}</p>
      {failedQuestion ? (
        <button type="button" onClick={() => void ask(failedQuestion)} disabled={pending} className={`${styles.retry} ${styles.btn}`}>
          Try again
        </button>
      ) : null}
    </div>
  ) : null;

  if (!chatting) {
    return (
      <>
        <div className={styles.welcome}>
          <span aria-hidden="true" className={styles.mark}>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2z" />
            </svg>
          </span>
          <h1 className={styles.welcomeTitle}>
            What can I help you <span className={styles.accent}>find?</span>
          </h1>
          <p className={styles.welcomeText}>Your AUB campus assistant. Answers come from official pages and the course catalogue, with sources.</p>
        </div>

        {errorCard}
        {composer}

        <section aria-label="Suggested questions">
          <ul className={styles.cards}>
            {SUGGESTIONS.map((item) => (
              <li key={item.text}>
                <button type="button" onClick={() => void ask(item.text)} disabled={pending} style={{ background: item.bg }} className={`${styles.card} ${styles.btn}`}>
                  <span className={styles.cardText}>
                    <span className={styles.cardTag} style={{ color: item.fg }}>
                      {item.tag}
                    </span>
                    <span className={styles.cardQuestion}>{item.text}</span>
                  </span>
                  <span aria-hidden="true" className={styles.cardGo} style={{ color: item.fg }}>
                    →
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </>
    );
  }

  return (
    <>
      <div className={styles.intro}>
        <div className={styles.introText}>
          <h1 className={styles.title}>Campus assistant</h1>
          <p className={styles.lead}>
            Answers about AUB from official pages and the course catalogue, with sources. Check the source before relying on a deadline or fee.
          </p>
        </div>
        <button type="button" onClick={clearConversation} disabled={pending} className={`${styles.newChat} ${styles.btn}`}>
          New chat
        </button>
      </div>

      <div role="log" aria-live="polite" aria-busy={pending} aria-label="Conversation" className={styles.log}>
        {turns.map((turn, index) => (
          <TurnView key={index} number={index + 1} turn={turn} />
        ))}
        {pending && asked ? (
          <>
            <p dir="auto" className={styles.bubble}>
              {asked}
            </p>
            <div role="status" className={styles.thinking}>
              <span aria-hidden="true" className={styles.dots}>
                <span />
                <span />
                <span />
              </span>
              Searching AUB pages…
            </div>
          </>
        ) : null}
        <div ref={endRef} className={styles.end} />
      </div>

      {errorCard}
      {composer}
    </>
  );
}

function TurnView({ number, turn }: { number: number; turn: Turn }) {
  const { answer } = turn;
  return (
    <>
      <p dir="auto" className={styles.bubble}>
        {turn.question}
      </p>
      {answer.insufficient_evidence ? <NoSource number={number} text={answer.answer} /> : <Answer number={number} answer={answer} />}
    </>
  );
}

function Answer({ number, answer }: { number: number; answer: AssistantAnswer }) {
  return (
    <article aria-label={`Answer ${number}`} className={styles.answer}>
      <p dir="auto" className={styles.answerText}>
        {answer.answer}
      </p>

      {answer.citations.length > 0 ? (
        <div className={styles.sources}>
          <span className={styles.sourcesLabel}>Sources</span>
          <ol className={styles.sourceList}>
            {answer.citations.map((citation, index) => (
              <li key={citation.chunk_id}>
                <a href={citation.url} target="_blank" rel="noopener noreferrer" title={citationSourceText(citation)} className={styles.pill}>
                  {index + 1} · {citation.title}
                  <ArrowUpRight size={16} strokeWidth={1.8} aria-hidden="true" />
                  <span className="sr-only">, {citationSourceText(citation)}, opens in a new tab</span>
                </a>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </article>
  );
}

/** No supporting source: English and Arabic as separate paragraphs, and the AUB website. */
function NoSource({ number, text }: { number: number; text: string }) {
  const { english, arabic } = splitBilingual(text);
  return (
    <article aria-label={`Answer ${number}`} className={styles.none}>
      <strong>No supporting source found</strong>
      {english ? <p dir="auto">{english}</p> : null}
      {arabic ? (
        <p dir="rtl" lang="ar" className={styles.arabic}>
          {arabic}
        </p>
      ) : null}
      <a href={AUB_WEBSITE} target="_blank" rel="noopener noreferrer" className={styles.siteLink}>
        Open the AUB website<span className="sr-only"> (opens in a new tab)</span>
        <ArrowUpRight size={16} strokeWidth={1.8} aria-hidden="true" />
      </a>
    </article>
  );
}
