"use client";

import { memo, useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent } from "react";
import { ArrowUp, ArrowUpRight, BookOpen, Clock, GraduationCap, MessageCircle, RotateCcw, Sparkles, Square } from "lucide-react";
import styles from "./assistant.module.css";
import { answerBlocks } from "../answer-blocks";
import { citationSourceText } from "../citation-text";
import {
  HISTORY_ANSWER_MAX_LENGTH,
  HISTORY_MAX_TURNS,
  isCitableUrl,
  QUESTION_MAX_LENGTH,
  QUESTION_MIN_LENGTH,
  type AssistantAnswer,
} from "../schema";

const GENERIC_ERROR = "Something went wrong. Your question is still here; please try again.";
const TIMEOUT_ERROR = "The assistant took too long to answer. Your question is still here; please try again.";

/** Longer than the server's own limit, so this only fires when the request is truly stuck. */
const REQUEST_TIMEOUT_MS = 45_000;

const EXAMPLE_QUESTIONS = [
  "How do I request a transcript?",
  "What are the library opening hours?",
  "How do I register for courses?",
];

/** The conversation is kept for this browser tab only, and capped. */
const STORAGE_KEY = "campus-assistant-conversation";
const MAX_SAVED_TURNS = 20;

type Turn = { question: string; answer: AssistantAnswer };


/** Reads the endpoint's reply; anything off-shape is treated as a failure. */
function readAnswer(body: unknown): AssistantAnswer | null {
  const value = body as Partial<AssistantAnswer> | null;
  if (!value || typeof value.answer !== "string" || !value.answer.trim() || !Array.isArray(value.citations)) return null;
  return {
    answer: value.answer,
    insufficient_evidence: value.insufficient_evidence === true,
    // Defence in depth: the server only cites stored official pages, but a link
    // is only rendered if it is one.
    citations: value.citations.filter((citation) => citation && typeof citation.url === "string" && isCitableUrl(citation.url)
      && typeof citation.title === "string" && typeof citation.chunk_id === "string"
      && (citation.retrieved_at === null || typeof citation.retrieved_at === "string")
      && (citation.source_label === undefined || typeof citation.source_label === "string")),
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

/** The saved conversation, re-checked like a server reply since storage can be edited. */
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

/** Conversation with the assistant: each question, its answer and clickable citations. */
export function AssistantPanel({userId}: {userId:string}) {
  const storageKey = `${STORAGE_KEY}:${userId}`;
  const [question, setQuestion] = useState("");
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Kept in this tab's session storage; the server render sees an empty conversation.
  const saved = useSyncExternalStore(subscribe, () => readSaved(storageKey), () => "[]");
  const turns = useMemo(() => parseTurns(saved), [saved]);
  const [asked, setAsked] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const conversationRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const log = conversationRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [turns.length, pending]);

  useEffect(() => () => {
    requestRef.current?.abort("unmount");
    requestRef.current = null;
  }, []);

  const trimmed = question.trim();
  const tooShort = trimmed.length < QUESTION_MIN_LENGTH;
  const followUp = turns.length > 0;

  async function ask(event?: FormEvent) {
    event?.preventDefault();
    if (requestRef.current || pending || tooShort) return;

    setPending(true);
    setAsked(trimmed);
    setError(null); setNotice(null);
    const controller = new AbortController();
    requestRef.current = controller;
    const timer = setTimeout(() => controller.abort("timeout"), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch("/api/campus-assistant", {
        method: "POST",
        signal: controller.signal,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          question: trimmed,
          history: turns.slice(-HISTORY_MAX_TURNS).map((turn) => ({
            question: turn.question,
            answer: turn.answer.answer.slice(0, HISTORY_ANSWER_MAX_LENGTH),
          })),
        }),
      });
      const body: unknown = await response.json().catch(() => null);

      if (controller.signal.aborted) throw new Error("Request aborted");
      if (requestRef.current !== controller) return;
      if (!response.ok) {
        const message = (body as { message?: unknown } | null)?.message;
        setError(typeof message === "string" ? message : GENERIC_ERROR);
        return;
      }
      const answer = readAnswer(body);
      if (!answer) {
        setError(GENERIC_ERROR);
        return;
      }
      const next = [...turns, { question: trimmed, answer }].slice(-MAX_SAVED_TURNS);
      saveTurns(storageKey, next);
      // Keep a follow-up draft typed while the current question was in flight.
      setQuestion(current => current.trim() === trimmed ? "" : current);
    } catch {
      if (requestRef.current === controller) {
        if (controller.signal.reason === "user") setNotice("Stopped waiting. Your question is still here.");
        else setError(controller.signal.aborted ? TIMEOUT_ERROR : GENERIC_ERROR);
      }
    } finally {
      clearTimeout(timer);
      if (requestRef.current === controller) {
        requestRef.current = null;
        setPending(false); setAsked(null);
        if (document.activeElement === document.body || document.activeElement === null) textareaRef.current?.focus({preventScroll:true});
      }
    }
  }

  function chooseExample(text: string) {
    setQuestion(text);
    textareaRef.current?.focus();
  }

  function clearConversation() {
    setError(null); setNotice("New conversation started.");
    saveTurns(storageKey, []);
    textareaRef.current?.focus({preventScroll:true});
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) {
      event.preventDefault();
      if (!event.repeat) formRef.current?.requestSubmit();
    }
  }

  const icons = [GraduationCap, Clock, BookOpen];
  return <div className={styles.assistant}>
    <section className={styles.workspace} aria-label="Campus assistant chat">
      <div className={styles.toolbar}>
        <span><MessageCircle size={17} aria-hidden="true" />Your conversation</span>
        {followUp && <button type="button" onClick={clearConversation} disabled={pending} className={styles.newConversation}>
          <RotateCcw size={14} aria-hidden="true" />New conversation
        </button>}
      </div>
      <div ref={conversationRef} role="log" aria-label="Conversation" aria-live="polite" aria-relevant="additions" tabIndex={0} className={styles.conversation}>
        {!followUp && !pending && <section className={styles.welcome} aria-labelledby="assistant-welcome">
          <span className={styles.welcomeIcon}><Sparkles size={24} aria-hidden="true" /></span>
          <h2 id="assistant-welcome">What can I help you find?</h2>
          <p>Ask about AUB services, courses, or your own saved events and semester plan.</p>
          <h3 id="assistant-examples">Try one of these</h3>
          <ul className={styles.examples} aria-labelledby="assistant-examples">{EXAMPLE_QUESTIONS.map((example,index)=>{
            const Icon=icons[index];
            return <li key={example}><button type="button" onClick={()=>chooseExample(example)}>
              <Icon size={19} aria-hidden="true" /><span>{example}</span><ArrowUpRight size={16} aria-hidden="true" />
            </button></li>;
          })}</ul>
        </section>}
        {turns.map((turn,index)=><TurnView key={index} number={index+1} question={turn.question} answer={turn.answer} />)}
        {pending && asked && <><QuestionBubble text={asked} /><p className={styles.searching}><span aria-hidden="true" className={styles.pulse} />Finding your answer…</p></>}
      </div>
      <div className={styles.composerArea}>
        {error && <div role="alert" className={styles.error}><p>{error}</p>{!tooShort && <button type="button" onClick={()=>void ask()} disabled={pending}>Try again</button>}</div>}
        {notice && <p role="status" className={styles.notice}>{notice}</p>}
        <form ref={formRef} onSubmit={ask} className={styles.composer}>
          <label htmlFor="assistant-question">{followUp ? "Ask a follow-up" : "Your question"}</label>
          <textarea ref={textareaRef} id="assistant-question" value={question} onChange={event=>setQuestion(event.target.value)} onKeyDown={onKeyDown}
            maxLength={QUESTION_MAX_LENGTH} rows={3} dir="auto" placeholder={followUp ? "What else would you like to know?" : "Type your question about AUB…"}
            aria-describedby="assistant-hint" />
          <div className={styles.composerActions}>
            <p id="assistant-hint"><span>{question.length}/{QUESTION_MAX_LENGTH}</span><span>Enter to ask · Shift + Enter for a new line</span></p>
            {pending ? <button key="stop" type="button" className={styles.submit} onClick={event=>{event.preventDefault();textareaRef.current?.focus({preventScroll:true});requestRef.current?.abort("user");}}><Square size={15} aria-hidden="true" />Stop</button>
              : <button key="ask" type="submit" className={styles.submit} disabled={tooShort}><ArrowUp size={17} aria-hidden="true" />Ask</button>}
          </div>
        </form>
      </div>
    </section>
    <p className={styles.sourceHint}>Check original sources for deadlines, fees and registration requirements.</p>
    <details className={styles.privacy}>
      <summary>How your questions are used</summary>
      <ul>
        <li>Most questions are answered from official AUB pages and the course catalogue. No personal data is sent with them.</li>
        <li>A question about yourself, such as your plan, saved events or posts, also uses your own CampusConnect data, and only yours.</li>
        <li>This conversation is kept in this browser tab only. &ldquo;New conversation&rdquo; clears it.</li>
      </ul>
    </details>
  </div>;
}

function QuestionBubble({text}: {text:string}) {
  return <div className={styles.questionRow}><p dir="auto" className={styles.question}>{text}</p></div>;
}

const TurnView = memo(function TurnView({number,question,answer}: Turn & {number:number}) {
  const blocks = answerBlocks(answer.answer);
  return <>
    <QuestionBubble text={question} />
    <section aria-label={`Answer ${number}`} className={`${styles.answer} ${answer.insufficient_evidence ? styles.uncertain : ""}`}>
      <p className={styles.answerLabel}><Sparkles size={15} aria-hidden="true" />Campus assistant</p>
      {answer.insufficient_evidence && <h2 className={styles.uncertainTitle}>No supporting source found</h2>}
      <div className={styles.answerText}>{blocks.map((block,index)=>block.kind === "paragraph"
        ? <p key={index} dir="auto">{block.lines.map(line=>line.text).join("\n")}</p>
        : block.kind === "bullets" ? <ul key={index} dir="auto">{block.lines.map((line,i)=><li key={i}>{line.text}</li>)}</ul>
        : <ol key={index} dir="auto">{block.lines.map((line,i)=><li key={i} value={line.number}>{line.text}</li>)}</ol>)}</div>
      {answer.citations.length > 0 && <details className={styles.sources}>
        <summary>Sources <span>{answer.citations.length}</span></summary>
        <ol>{answer.citations.map(citation=><li key={citation.chunk_id}>
          <a href={citation.url} target="_blank" rel="noopener noreferrer">{citation.title}<ArrowUpRight size={13} aria-hidden="true" /><span className="sr-only"> (opens in a new tab)</span></a>
          <span className={styles.sourceMeta}>{citationSourceText(citation)}</span>
        </li>)}</ol>
      </details>}
    </section>
  </>;
});
