import { createClient } from "@/lib/supabase/server";
import CommentForm from "./comment-form";
import ReplyButton from "./reply-button";
import { ReportDialog } from "@/modules/moderation";
import styles from "./post-page.module.css";

type CommentRow = {
  id: string;
  author_id: string;
  parent_id: string | null;
  body: string;
  status: "published" | "removed";
  created_at: string;
};

type CommentSectionProps = {
  postId: string;
  userId: string;
  comments: CommentRow[];
  /** Shows the number in the heading ("Comments (3)"). */
  showCount?: boolean;
};

export async function loadComments(postId: string) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("post_comments")
    .select("id, author_id, parent_id, body, status, created_at")
    .eq("post_id", postId)
    .order("created_at", { ascending: true });

  if (error) {
    console.error("Failed to load comments:", error);
    throw new Error("Failed to load comments.");
  }

  return (data ?? []) as CommentRow[];
}

function CommentMeta({
  comment,
  userId,
}: {
  comment: CommentRow;
  userId: string;
}) {
  return (
    <p className={styles.commentHead}>
      <strong>{comment.author_id === userId ? "You" : "CampusConnect student"}</strong>
      <span>
        {" · "}
        <time dateTime={comment.created_at}>{new Date(comment.created_at).toLocaleString("en-US", { timeZone: "Asia/Beirut" })}</time>
      </span>
    </p>
  );
}

export default function CommentSection({
  postId,
  userId,
  comments,
  showCount = false,
}: CommentSectionProps) {
  const topLevel = comments.filter((comment) => !comment.parent_id);

  const repliesByParent = new Map<string, CommentRow[]>();

  for (const comment of comments) {
    if (!comment.parent_id) continue;

    const siblings = repliesByParent.get(comment.parent_id) ?? [];
    siblings.push(comment);
    repliesByParent.set(comment.parent_id, siblings);
  }

  return (
    <section aria-labelledby="comments-heading" className={styles.comments}>
      <h2 id="comments-heading" className={styles.commentsTitle}>
        Comments{showCount ? ` (${comments.length})` : ""}
      </h2>

      <CommentForm postId={postId} />

      {topLevel.length === 0 ? (
        <p className={styles.none}>No comments yet. Reply above.</p>
      ) : (
        <ul className={styles.list}>
          {topLevel.map((comment) => (
            <li key={comment.id} id={`comment-${comment.id}`} className={styles.comment}>
              <CommentMeta comment={comment} userId={userId} />

              {comment.status === "removed" ? (
                <p className={`${styles.commentText} ${styles.removed}`}>Removed by a moderator.</p>
              ) : (
                <p dir="auto" className={styles.commentText}>
                  {comment.body}
                </p>
              )}

              {comment.status === "published" ? (
                <div className={styles.commentTools}>
                  <ReplyButton postId={postId} parentId={comment.id} />
                  {comment.author_id !== userId ? (
                    <ReportDialog targetType="comment" targetId={comment.id} />
                  ) : null}
                </div>
              ) : null}

              {(repliesByParent.get(comment.id) ?? []).length > 0 && (
                <ul className={styles.replies}>
                  {(repliesByParent.get(comment.id) ?? []).map((reply) => (
                    <li key={reply.id} id={`comment-${reply.id}`}>
                      <CommentMeta comment={reply} userId={userId} />

                      {reply.status === "removed" ? (
                        <p className={`${styles.commentText} ${styles.removed}`}>Removed by a moderator.</p>
                      ) : (
                        <>
                          <p dir="auto" className={styles.commentText}>
                            {reply.body}
                          </p>
                          {reply.author_id !== userId ? (
                            <div className={styles.commentTools}>
                              <ReportDialog targetType="comment" targetId={reply.id} />
                            </div>
                          ) : null}
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
