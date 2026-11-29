
"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { deletePost } from "@/modules/posts/client";

type DeletePostButtonProps = {
  postId: string;
  /** Where to go once it is deleted; the feed unless the page says otherwise. */
  afterDelete?: string;
};

export default function DeletePostButton({
  postId,
  afterDelete = "/home",
}: DeletePostButtonProps) {
  const router = useRouter();

  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const openerRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);

  // The dialog takes focus on its safe choice, Cancel; closing it gives
  // focus back to Delete post, so a keyboard user is never left behind it.
  useEffect(() => {
    if (confirming) cancelRef.current?.focus();
    else if (wasConfirming.current) openerRef.current?.focus();
    wasConfirming.current = confirming;
  }, [confirming]);

  async function handleDelete() {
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

      router.push(afterDelete);
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
      setDeleting(false);
    }
  }

  return (
    <>
      <button
        ref={openerRef}
        type="button"
        onClick={() => {
          setError("");
          setConfirming(true);
        }}
        className="min-h-11 rounded-lg bg-[var(--danger)] px-4 py-2 text-sm font-medium text-white hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)]"
      >
        Delete post
      </button>

      {confirming && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4">
          <div
            role="alertdialog"
            aria-modal="true"
            onKeyDown={(event) => {
              if (event.key === "Escape" && !deleting) setConfirming(false);
            }}
            aria-labelledby="delete-post-title"
            aria-describedby="delete-post-description"
            className="w-full max-w-md rounded-xl border border-[var(--border)] bg-white p-6 shadow-xl"
          >
            <h2
              id="delete-post-title"
              className="text-xl font-semibold text-[var(--ink)]"
            >
              Delete this post?
            </h2>

            <p
              id="delete-post-description"
              className="mt-3 text-sm text-[var(--ink-soft)]"
            >
              This post will disappear from the feed and will
              no longer be visible to other students.
            </p>

            {error && (
              <p
                role="alert"
                className="mt-4 text-sm text-[var(--danger)]"
              >
                {error}
              </p>
            )}

            <div className="mt-6 flex justify-end gap-3">
              <button
                ref={cancelRef}
                type="button"
                disabled={deleting}
                onClick={() => setConfirming(false)}
                className="min-h-11 rounded-lg border border-[var(--border)] px-4 py-2 text-sm text-[var(--ink-soft)] hover:bg-[var(--maroon-50)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)] disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                aria-busy={deleting || undefined}
                className="min-h-11 rounded-lg bg-[var(--danger)] px-4 py-2 text-sm font-medium text-white hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)] disabled:opacity-50"
              >
                {deleting ? "Deleting…" : "Yes, delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
