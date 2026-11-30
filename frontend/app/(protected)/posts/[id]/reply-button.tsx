"use client";

import { useState } from "react";
import CommentForm from "./comment-form";
import styles from "./post-page.module.css";

type ReplyButtonProps = {
  postId: string;
  parentId: string;
};

export default function ReplyButton({
  postId,
  parentId,
}: ReplyButtonProps) {
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={`${styles.link} ${styles.btn}`}>
        Reply
      </button>
    );
  }

  return (
    <div className={styles.replyForm}>
      <CommentForm
        postId={postId}
        parentId={parentId}
        placeholder="Write a reply…"
        submitLabel="Reply"
        onDone={() => setOpen(false)}
      />
    </div>
  );
}
