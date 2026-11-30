import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { CATEGORY_TONES } from "@/modules/posts/category-tones";
import { VoteButton } from "@/modules/posts/FeedCardButtons";
import type { CommunityPost } from "../types";
import { formatDate } from "./styles";
import styles from "../communities-page.module.css";

/** A community post in the feed: the vote and comment count are icons with numbers, as on the home feed. */
export function FeedPost({ post, upvoted, showCommunity = true }: { post: CommunityPost; upvoted: boolean; showCommunity?: boolean }) {
  const tone = CATEGORY_TONES[post.category] ?? CATEGORY_TONES.General;

  return (
    <article className={`${styles.post} ${styles.tinted}`} style={{ background: tone.card }}>
      <div className={styles.postHead}>
        {showCommunity ? <Link href={`/communities/${post.communitySlug}`}>{post.communityName}</Link> : null}
        <span>
          {post.authorName ?? "CampusConnect student"} · <time dateTime={post.createdAt}>{formatDate(post.createdAt)}</time>
        </span>
      </div>

      <Link href={`/posts/${post.id}`} className={styles.postBody}>
        <span className={styles.postTitle}>{post.title}</span>
        <p className={styles.postText}>{post.body}</p>
      </Link>

      <div className={styles.postFoot}>
        <VoteButton postId={post.id} title={post.title} count={post.upvoteCount} voted={upvoted} lead={false} />
        <Link
          href={`/posts/${post.id}#comments-heading`}
          aria-label={`Comment on ${post.title}, ${post.commentCount} comments`}
          title="Comments"
          className={`${styles.count} ${styles.btn}`}
        >
          <MessageCircle size={18} strokeWidth={1.8} aria-hidden="true" />
          <span>{post.commentCount}</span>
        </Link>
        <span className={styles.tag} style={{ background: "#FFFFFF", color: tone.tagInk }}>
          {post.category}
        </span>
      </div>
    </article>
  );
}
