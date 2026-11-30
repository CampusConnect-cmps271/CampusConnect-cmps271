import Link from "next/link";
import { formatPostDate } from "@/modules/profiles";
import { meetingMethodLabel } from "../schema";
import type { SkillSwapCard } from "../types";
import styles from "../skillswap.module.css";

/** One SkillSwap post on the board: who, both skills, how and when. */
export function SkillSwapCardView({ card }: { card: SkillSwapCard }) {
  return (
    <article className={`${styles.card} h-full`}>
      <div className={styles.who}>
        <span aria-hidden="true" className={styles.avatar}>
          {card.authorName.trim().charAt(0).toUpperCase() || "C"}
        </span>
        <span className={styles.whoText}>
          <Link href={`/profile/${card.authorId}`}>{card.authorName}</Link>
          <time dateTime={card.createdAt} className={styles.date}>
            {formatPostDate(card.createdAt)}
          </time>
        </span>
      </div>

      <div className={styles.pair}>
        <div className={`${styles.skill} ${styles.skillTeach}`}>
          <h3 className={styles.skillLabel}>Can teach</h3>
          <p className={`${styles.skillText} ${styles.clamp}`}>{card.canTeach}</p>
        </div>
        <span aria-hidden="true" className={styles.arrows}>
          ⇄
        </span>
        <div className={`${styles.skill} ${styles.skillLearn}`}>
          <h3 className={styles.skillLabel}>Wants to learn</h3>
          <p className={`${styles.skillText} ${styles.clamp}`}>{card.wantsToLearn}</p>
        </div>
      </div>

      <div className={styles.foot}>
        <p className={styles.meta}>
          {meetingMethodLabel(card.meetingMethod)}
          {card.availability ? <> · {card.availability}</> : null}
        </p>
        <Link href={`/posts/${card.postId}`} className={`${styles.pill} ${styles.primary} ${styles.btn}`}>
          View swap<span className="sr-only"> from {card.authorName}</span>
        </Link>
      </div>
    </article>
  );
}
