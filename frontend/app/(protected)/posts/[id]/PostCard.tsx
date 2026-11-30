"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { editPost } from "@/modules/posts/client";
import { deletePost } from "@/modules/posts/client";
import { togglePostUpvote } from "@/modules/posts/client";
import { toggleSavedPost } from "@/modules/saved";
import { pinPost, unpinPost } from "@/modules/profiles/client";
import { CATEGORY_TONES, FALLBACK_TONE } from "@/modules/posts/client";
import { useToggle } from "@/modules/posts/client";
import styles from "./post-page.module.css";

const ICON = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

type PostCardProps = {
  /** `editedAt` is the post's edited_at as the page loaded it; an edit is refused if it has changed since. */
  post: { id: string; title: string; body: string; category: string; editedAt: string | null };
  when: string;
  editedWhen: string | null;
  author: { name: string; initial: string; href: string | null };
  isOwner: boolean;
  upvotes: number;
  upvoted: boolean;
  saved: boolean;
  commentCount: number;
  pinned: boolean;
  /** Category names for the edit form; empty for SkillSwap posts, which edit elsewhere. */
  categories: string[];
  /** The SkillSwap template, shown instead of the plain body. */
  details: ReactNode;
  /** The post's images, below its text. */
  media?: ReactNode;
  /** " in <community>", rendered on the server. */
  postedIn: ReactNode;
  /** Message button, for other students' posts. */
  extras: ReactNode;
  /** Report button, for other students' posts. */
  report: ReactNode;
};

type Mode = "read" | "edit" | "delete";

export default function PostCard(props: PostCardProps) {
  const { post, isOwner, categories, details } = props;
  const router = useRouter();

  const [mode, setMode] = useState<Mode>("read");
  const [menuOpen, setMenuOpen] = useState(false);
  const [shown, setShown] = useState({ title: post.title, body: post.body, category: post.category });
  const [draft, setDraft] = useState(shown);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  const menuRoot = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const titleField = useRef<HTMLInputElement>(null);

  const vote = useToggle(props.upvoted, () => togglePostUpvote(post.id));
  const save = useToggle(props.saved, () => toggleSavedPost(post.id));
  // Pin and unpin are two actions; the one that runs depends on the state being switched to.
  const pin = useToggle(props.pinned, async (next) => {
    const result = next ? await pinPost(post.id) : await unpinPost(post.id);
    return "error" in result ? { error: result.error } : {};
  });
  const votes = props.upvotes + (vote.on ? 1 : 0) - (props.upvoted ? 1 : 0);

  // The menu closes on Escape (focus returns to its button) or a click outside it.
  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenuOpen(false);
      menuButton.current?.focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuRoot.current?.contains(event.target)) setMenuOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (mode === "edit") titleField.current?.focus();
  }, [mode]);

  function startEdit() {
    setDraft(shown);
    setError("");
    setMenuOpen(false);
    setMode("edit");
  }

  async function saveEdit() {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const result = await editPost(post.id, draft, post.editedAt);
      if (result.fieldErrors) {
        setError(Object.values(result.fieldErrors)[0] ?? "Please check your inputs.");
        return;
      }
      if (!result.success) {
        setError(result.error ?? "Unable to update post.");
        return;
      }
      setShown(draft);
      setMode("read");
      // The page reads its "Last edited" time and the edit check from the server.
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (deleting) return;
    setDeleting(true);
    setError("");
    try {
      const result = await deletePost(post.id);
      if (result.error) {
        setError(result.error);
        setDeleting(false);
        return;
      }
      router.push("/home");
    } catch {
      setError("Something went wrong. Please try again.");
      setDeleting(false);
    }
  }

  function focusCommentBox() {
    const box = document.getElementById("comment-box");
    box?.scrollIntoView({ block: "center", behavior: "smooth" });
    box?.focus({ preventScroll: true });
  }

  const tone = CATEGORY_TONES[shown.category] ?? FALLBACK_TONE;
  const isSkillSwap = categories.length === 0;
  const canSaveEdit = draft.title.trim().length > 0 && draft.body.trim().length > 0 && !saving;
  const message = error || pin.error || vote.error || save.error;

  return (
    <article className={styles.card}>
      <div className={styles.who}>
        <span aria-hidden="true" className={styles.avatar}>{props.author.initial}</span>
        <div className={styles.whoText}>
          <strong className={styles.name}>
            {props.author.href ? <Link href={props.author.href}>{props.author.name}</Link> : props.author.name}
            {props.postedIn}
          </strong>
          <span className={styles.when}>{props.when}</span>
        </div>

        {isOwner ? (
          <div className={styles.slot} ref={menuRoot}>
            <button
              ref={menuButton}
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-expanded={menuOpen}
              aria-label="Post options: edit, pin or delete"
              className={`${styles.more} ${styles.btn}`}
            >
              ⋯
            </button>
            {menuOpen && (
              <div className={styles.menu}>
                {isSkillSwap ? (
                  <Link href={`/posts/${post.id}/edit`} className={`${styles.menuItem} ${styles.btn}`}>
                    Edit post
                  </Link>
                ) : (
                  <button type="button" onClick={startEdit} className={`${styles.menuItem} ${styles.btn}`}>
                    Edit post
                  </button>
                )}
                <button
                  type="button"
                  disabled={pin.pending}
                  onClick={() => {
                    setMenuOpen(false);
                    void pin.toggle();
                  }}
                  className={`${styles.menuItem} ${styles.btn}`}
                >
                  {pin.on ? "Unpin from profile" : "Pin to profile"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setError("");
                    setMode("delete");
                  }}
                  className={`${styles.menuItem} ${styles.menuDanger} ${styles.btn}`}
                >
                  Delete post
                </button>
              </div>
            )}
          </div>
        ) : (
          props.report
        )}
      </div>

      <div className={styles.tags}>
        <span className={styles.tag} style={{ background: tone.card, color: tone.tagInk }}>{shown.category}</span>
        {isOwner && pin.on && <span className={`${styles.tag} ${styles.tagPinned}`}>Pinned to profile</span>}
      </div>

      {mode !== "edit" && (
        <div className={styles.reading}>
          <h1 dir="auto" className={styles.title}>{shown.title}</h1>
          {details ?? <p dir="auto" className={styles.text}>{shown.body}</p>}
          {props.media}
          {props.editedWhen && <p className={styles.edited}>Last edited {props.editedWhen}</p>}
        </div>
      )}

      {mode === "edit" && (
        <div className={styles.editing}>
          <input
            ref={titleField}
            aria-label="Post title"
            dir="auto"
            value={draft.title}
            maxLength={200}
            onChange={(event) => setDraft({ ...draft, title: event.target.value })}
            className={`${styles.field} ${styles.fieldTitle}`}
          />
          <select
            aria-label="Category"
            value={draft.category}
            onChange={(event) => setDraft({ ...draft, category: event.target.value })}
            className={`${styles.field} ${styles.fieldBody}`}
          >
            {categories.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
          <textarea
            aria-label="Post text"
            dir="auto"
            rows={4}
            value={draft.body}
            maxLength={10000}
            onChange={(event) => setDraft({ ...draft, body: event.target.value })}
            className={`${styles.field} ${styles.fieldBody}`}
          />
          <div className={styles.buttons}>
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setError("");
                setMode("read");
              }}
              className={`${styles.pill} ${styles.pillSoft} ${styles.btn}`}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!canSaveEdit}
              onClick={() => void saveEdit()}
              className={`${styles.pill} ${canSaveEdit ? styles.pillOn : styles.pillDisabled} ${styles.btn}`}
            >
              {saving ? "Saving…" : "Save changes"}
            </button>
          </div>
        </div>
      )}

      {mode === "delete" && (
        <div role="alert" className={styles.confirm}>
          <span className={styles.confirmText}>Delete this post? This can&apos;t be undone.</span>
          <div className={styles.buttons}>
            <button
              type="button"
              disabled={deleting}
              onClick={() => setMode("read")}
              className={`${styles.pill} ${styles.pillWhite} ${styles.btn}`}
            >
              Keep post
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void confirmDelete()}
              className={`${styles.pill} ${styles.pillDanger} ${styles.btn}`}
            >
              {deleting ? "Deleting…" : "Delete"}
            </button>
          </div>
        </div>
      )}

      {message && (
        <p role="alert" className={styles.error}>{message}</p>
      )}

      <div className={styles.actions}>
        <button
          type="button"
          onClick={() => void vote.toggle()}
          disabled={vote.pending}
          aria-pressed={vote.on}
          aria-label={`Upvote ${votes}`}
          title="Upvote"
          className={`${styles.pill} ${vote.on ? styles.pillOn : styles.pillSoft} ${styles.btn}`}
        >
          <svg {...ICON}><path d="M12 19V5M6 11l6-6 6 6" /></svg>
          <span aria-hidden="true">{votes}</span>
        </button>
        <button
          type="button"
          onClick={focusCommentBox}
          aria-label={`Comment ${props.commentCount}`}
          title="Comment"
          className={`${styles.pill} ${styles.pillSoft} ${styles.btn}`}
        >
          <svg {...ICON}><path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3 21l2.1-5.7A8.4 8.4 0 1 1 21 11.5z" /></svg>
          <span aria-hidden="true">{props.commentCount}</span>
        </button>
        <button
          type="button"
          onClick={() => void save.toggle()}
          disabled={save.pending}
          aria-pressed={save.on}
          aria-label={save.on ? "Saved" : "Save"}
          title={save.on ? "Saved" : "Save"}
          className={`${styles.pill} ${styles.save} ${save.on ? styles.pillOn : styles.pillSoft} ${styles.btn}`}
        >
          <svg {...ICON}><path d="M6 3h12v18l-6-4-6 4z" /></svg>
        </button>
      </div>

      {props.extras && <div className={styles.extras}>{props.extras}</div>}
    </article>
  );
}
