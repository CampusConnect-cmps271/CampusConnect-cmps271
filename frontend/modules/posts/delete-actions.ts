
"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/modules/auth";
import { log } from "@/modules/logging";
import { createClient } from "@/lib/supabase/server";

export type DeletePostResult = {
  success?: boolean;
  error?: string;
};

// What the student reads. The database's own message stays in the logs,
// where only its code is kept (SCRUM-305).
const LOAD_FAILED = "We couldn't load this post. Please try again.";
const DELETE_FAILED = "We couldn't delete this post. Please try again.";

export async function deletePost(
  postId: string
): Promise<DeletePostResult> {
  const user = await requireUser();
  const supabase = await createClient();

  const { data: post, error: lookupError } = await supabase
    .from("posts")
    .select("id, author_id, status")
    .eq("id", postId)
    .eq("status", "published")
    .maybeSingle();

  if (lookupError) {
    log.error("posts.delete.lookup_failure", { postId, code: lookupError.code ?? null }, { userId: user.id });
    return { error: LOAD_FAILED };
  }

  if (!post) {
    return { error: "Post not found." };
  }

  if (post.author_id !== user.id) {
    return {
      error: "You cannot delete someone else's post.",
    };
  }

  const { error: deleteError } = await supabase
    .from("posts")
    .update({
      status: "deleted",
    })
    .eq("id", postId)
    .eq("author_id", user.id)
    .eq("status", "published");

  if (deleteError) {
    log.error("posts.delete.failure", { postId, code: deleteError.code ?? null }, { userId: user.id });
    return { error: DELETE_FAILED };
  }

  log.info("posts.delete.success", { postId }, { userId: user.id });
  revalidatePath("/home");
  revalidatePath("/skillswap");
  revalidatePath(`/posts/${postId}`);

  return { success: true };
}
