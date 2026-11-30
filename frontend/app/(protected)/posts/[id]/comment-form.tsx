"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { addComment } from "@/modules/comments";
import styles from "./post-page.module.css";

type CommentFormProps = {
  postId: string;
  parentId?: string;
  placeholder?: string;
  /** Move focus into the box on mount; used when a reply box is opened on purpose. */
  autoFocus?: boolean;
  submitLabel?: string;
  onDone?: () => void;
};

export default function CommentForm({
  postId,
  parentId,
  placeholder = "Share an answer or ask a follow-up",
  autoFocus = false,
  submitLabel = "Comment",
  onDone,
}: CommentFormProps) {
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const empty = body.trim().length === 0;

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    await submit();
  }

  async function submit() {
    if (loading || empty) return;

    setLoading(true);
    setError("");

    try {
      const result = await addComment(postId, {
        body,
        parentId: parentId ?? null,
      });

      if (result.error) {
        setError(result.error);
        return;
      }

      // The action revalidates this page, which brings in the new comment.
      setBody("");
      onDone?.();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className={parentId ? styles.replyForm : undefined}>
      <div className={styles.compose}>
        <textarea
          id={parentId ? undefined : "comment-box"}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          onKeyDown={(event) => {
            // Ctrl or Cmd with Enter posts; plain Enter adds a line.
            if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) {
              event.preventDefault();
              void submit();
            }
          }}
          placeholder={placeholder}
          autoFocus={autoFocus}
          aria-label={parentId ? "Write a reply" : "Write a comment"}
          maxLength={2000}
          rows={2}
          dir="auto"
          className={styles.field}
        />

        <button
          type="submit"
          disabled={loading || empty}
          aria-label={parentId ? undefined : loading ? "Posting…" : submitLabel}
          title={parentId ? undefined : submitLabel}
          className={`${styles.pill} ${styles.send} ${loading || empty ? styles.pillDisabled : styles.pillOn} ${styles.btn}`}
        >
          {parentId ? (
            loading ? "Posting…" : submitLabel
          ) : (
            <Send size={18} strokeWidth={1.8} aria-hidden="true" />
          )}
        </button>

        {onDone && (
          <button type="button" onClick={onDone} className={`${styles.pill} ${styles.pillSoft} ${styles.btn}`}>
            Cancel
          </button>
        )}
      </div>

      {/* The count appears only near the limit, so it is not noise on short comments. */}
      {body.length >= 1800 ? <p className={styles.commentCount}>{body.length}/2000</p> : null}

      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </form>
  );
}
