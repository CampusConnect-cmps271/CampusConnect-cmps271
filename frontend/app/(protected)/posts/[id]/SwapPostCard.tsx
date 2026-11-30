"use client";

import { SkillSwapText, skillSwapText } from "@/modules/skillswap/client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { deletePost } from "@/modules/posts/client";
import { togglePostUpvote } from "@/modules/posts/client";
import { toggleSavedPost } from "@/modules/saved";
import { pinPost, unpinPost } from "@/modules/profiles/client";
import { CATEGORY_TONES } from "@/modules/posts/client";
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

type SwapPostCardProps = {
  postId: string;
  when: string;
  editedWhen: string | null;
  author: { name: string; initial: string; href: string | null };
  isOwner: boolean;
  upvotes: number;
  upvoted: boolean;
  saved: boolean;
  pinned: boolean;
  swap: { canTeach: string; wantsToLearn: string; meeting: string; availability: string | null; details: string | null };
  /** The message button, for another student's swap. */
  message: ReactNode;
  /** The poster's public profile in brief (major, class year, interests), when they have any. */
  facts?: ReactNode;
  /** The report button, for another student's swap. */
  report: ReactNode;
};

/**
 * A SkillSwap post: both skills as tiles, how to meet, and the owner's menu.
 * Other posts use PostCard; this one is only for SkillSwap posts.
 */
export default function SwapPostCard({ postId, when, editedWhen, author, isOwner, upvotes, upvoted, saved, pinned, swap, message, facts, report }: SwapPostCardProps) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  const menuRoot = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);

  const vote = useToggle(upvoted, () => togglePostUpvote(postId));
  const save = useToggle(saved, () => toggleSavedPost(postId));
  const pin = useToggle(pinned, async (next) => {
    const result = next ? await pinPost(postId) : await unpinPost(postId);
    return "error" in result ? { error: result.error } : {};
  });
  const votes = upvotes + (vote.on ? 1 : 0) - (upvoted ? 1 : 0);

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

  async function confirmDelete() {
    if (deleting) return;
    setDeleting(true);
    setError("");
    try {
      const result = await deletePost(postId);
      if (result.error) {
        setError(result.error);
        setDeleting(false);
        return;
      }
      router.push("/skillswap?notice=deleted");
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

  const tone = CATEGORY_TONES.SkillSwap;
  const message_ = error || pin.error || vote.error || save.error;

  return (
    <article className={`${styles.card} ${styles.swapCard}`}>
      <div className={styles.who}>
        <span aria-hidden="true" className={styles.avatar}>
          {author.initial}
        </span>
        <div className={styles.whoText}>
          <strong className={styles.name}>{author.href ? <Link href={author.href}>{author.name}</Link> : author.name}</strong>
          <span className={styles.when}>{when}</span>
          {facts}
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
            {menuOpen ? (
              <div className={styles.menu}>
                <Link href={`/skillswap/${postId}/edit`} className={`${styles.menuItem} ${styles.btn}`}>
                  Edit swap
                </Link>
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
                    setConfirming(true);
                  }}
                  className={`${styles.menuItem} ${styles.menuDanger} ${styles.btn}`}
                >
                  Delete swap
                </button>
              </div>
            ) : null}
          </div>
        ) : (
          report
        )}
      </div>

      <div className={styles.tags}>
        <span className={styles.tag} style={{ background: tone.card, color: tone.tagInk }}>
          SkillSwap
        </span>
        {isOwner && pin.on ? <span className={`${styles.tag} ${styles.tagPinned}`}>Pinned to profile</span> : null}
      </div>

      <h1 className="sr-only">
        Skill swap: can teach {swap.canTeach}, wants to learn {swap.wantsToLearn}
      </h1>

      <section aria-label="Skill swap" style={{ display: "contents" }}>
      <div className={styles.swapPair}>
        <div className={`${styles.swapSkill} ${styles.swapTeach}`}>
          <h2 className={styles.swapLabel}>Can teach</h2>
          <p dir="auto" className={styles.swapText}>
            <SkillSwapText parts={skillSwapText(swap.canTeach)} />
          </p>
        </div>
        <span aria-hidden="true" className={styles.swapArrows}>
          ⇄
        </span>
        <div className={`${styles.swapSkill} ${styles.swapLearn}`}>
          <h2 className={styles.swapLabel}>Wants to learn</h2>
          <p dir="auto" className={styles.swapText}>
            <SkillSwapText parts={skillSwapText(swap.wantsToLearn)} />
          </p>
        </div>
      </div>

      <dl className={styles.swapFacts}>
        <div className={styles.swapFact}>
          <dt>
            <strong>Meeting</strong>
          </dt>
          <dd style={{ margin: 0 }}>{swap.meeting}</dd>
        </div>
        {swap.availability ? (
          <div className={styles.swapFact}>
            <dt>
              <strong>Availability</strong>
            </dt>
            <dd dir="auto" style={{ margin: 0 }}>
              <SkillSwapText parts={skillSwapText(swap.availability)} />
            </dd>
          </div>
        ) : null}
      </dl>

      {swap.details ? (
        <p dir="auto" className={styles.swapMore}>
          <SkillSwapText parts={skillSwapText(swap.details)} />
        </p>
      ) : null}
      </section>
      {editedWhen ? <p className={styles.edited}>Last edited {editedWhen}</p> : null}

      {!isOwner ? (
        <div className={styles.swapCtaRow}>
          <button type="button" onClick={focusCommentBox} className={`${styles.pill} ${styles.swapCta} ${styles.btn}`}>
            Comment to arrange a swap
          </button>
          {message}
        </div>
      ) : null}

      {confirming ? (
        <div role="alert" className={styles.confirm}>
          <span className={styles.confirmText}>Delete this skill swap? This can&apos;t be undone.</span>
          <div className={styles.buttons}>
            <button type="button" disabled={deleting} onClick={() => setConfirming(false)} className={`${styles.pill} ${styles.pillWhite} ${styles.btn}`}>
              Keep swap
            </button>
            <button type="button" disabled={deleting} onClick={() => void confirmDelete()} className={`${styles.pill} ${styles.pillDanger} ${styles.btn}`}>
              {deleting ? "Deleting…" : "Delete"}
            </button>
          </div>
        </div>
      ) : null}

      {message_ ? (
        <p role="alert" className={styles.error}>
          {message_}
        </p>
      ) : null}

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
          <svg {...ICON}>
            <path d="M12 19V5M6 11l6-6 6 6" />
          </svg>
          <span aria-hidden="true">{votes}</span>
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
          <svg {...ICON}>
            <path d="M6 3h12v18l-6-4-6 4z" />
          </svg>
        </button>
      </div>
    </article>
  );
}
