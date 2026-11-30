import Link from "next/link";
import { Pin } from "lucide-react";
import { CATEGORY_TONES, FALLBACK_TONE } from "@/modules/posts/category-tones";
import { formatPostDate } from "../pinned-post";
import type { PinnedPost } from "../types";
import styles from "../profile.module.css";

/** The pinned post under a profile card, linking to the full post. */
export function PinnedPostCard({ post }: { post: PinnedPost }) {
  const tone = CATEGORY_TONES[post.category] ?? FALLBACK_TONE;

  return (
    <section aria-labelledby="pinned-post-heading" className={styles.pinned}>
      <h2 id="pinned-post-heading" className={styles.pinnedHead}>
        <Pin aria-hidden="true" size={14} />
        Pinned post
      </h2>

      <Link href={`/posts/${post.id}`} className={styles.pinnedLink}>
        <div className={styles.pinnedMeta}>
          <span className={styles.pinnedTag} style={{ background: tone.card, color: tone.tagInk }}>
            {post.category}
          </span>
          <time dateTime={post.createdAt}>{formatPostDate(post.createdAt)}</time>
        </div>

        <h3 dir="auto" className={styles.pinnedTitle}>
          {post.title}
        </h3>

        {post.excerpt ? (
          <p dir="auto" className={styles.pinnedText}>
            {post.excerpt}
          </p>
        ) : null}
      </Link>
    </section>
  );
}
