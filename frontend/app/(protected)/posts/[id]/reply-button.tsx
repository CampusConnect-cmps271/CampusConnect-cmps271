"use client";

import { useRef, useState } from "react";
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
  const buttonRef = useRef<HTMLButtonElement>(null);

  function close() {
    setOpen(false);
    // The form unmounts, so give focus back to the control that opened it.
    requestAnimationFrame(() => buttonRef.current?.focus());
  }

  if (!open) {
    return (
      <button ref={buttonRef} type="button" onClick={() => setOpen(true)} className={`${styles.link} ${styles.btn}`}>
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
        autoFocus
        onDone={close}
      />
    </div>
  );
}
