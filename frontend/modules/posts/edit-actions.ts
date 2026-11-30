
"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/modules/auth";
import { createClient } from "@/lib/supabase/server";
import { checkContentRestrictions } from "@/modules/moderation";
import { postSchema } from "./schema";

export type EditPostResult = {
  error?: string;
  fieldErrors?: Record<string, string>;
  success?: boolean;
};

/** Another tab or device saved the post after this form loaded. */
const STALE_POST_EDIT = "This post changed since you opened it. Reload to see the latest version.";

/**
 * Saves the author's edit. `loadedEditedAt` is the post's `edited_at` as the
 * form loaded it (null if never edited); the save is refused when it no
 * longer matches, so the later of two tabs can't silently replace the other.
 */
export async function editPost(
  postId: string,
  input: unknown,
  loadedEditedAt: string | null
): Promise<EditPostResult> {
  const user = await requireUser();

  if (loadedEditedAt !== null && (typeof loadedEditedAt !== "string" || Number.isNaN(Date.parse(loadedEditedAt)))) {
    return { error: "Unable to update post. Reload the page and try again." };
  }

  const validation = postSchema.safeParse(input);

  if (!validation.success) {
    const errors = validation.error.flatten().fieldErrors;

    return {
      fieldErrors: Object.fromEntries(
        Object.entries(errors)
          .filter(([, messages]) => messages?.length)
          .map(([field, messages]) => [
            field,
            messages![0],
          ])
      ),
    };
  }

  const restriction = await checkContentRestrictions({
    userId: user.id,
    contentType: "post",
    title: validation.data.title,
    body: validation.data.body,
    excludeId: postId,
  });

  if (!restriction.allowed) {
    return { error: restriction.message };
  }

  const supabase = await createClient();

  const update = supabase
    .from("posts")
    .update({
      title: validation.data.title,
      body: validation.data.body,
      category: validation.data.category,
      edited_at: new Date().toISOString(),
    })
    .eq("id", postId)
    .eq("author_id", user.id)
    .eq("status", "published");

  const { data, error } = await (loadedEditedAt === null
    ? update.is("edited_at", null)
    : update.eq("edited_at", loadedEditedAt)
  )
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Post update error:", {
      code: error.code,
      message: error.message,
      details: error.details,
    });

    return {
      error: "Unable to update post. Check the server terminal.",
    };
  }

  if (!data) {
    // Nothing matched: either the post is gone (or not this author's), or
    // it was saved elsewhere after this form loaded.
    const { data: current } = await supabase
      .from("posts")
      .select("id")
      .eq("id", postId)
      .eq("author_id", user.id)
      .eq("status", "published")
      .maybeSingle();

    if (current) return { error: STALE_POST_EDIT };

    console.error(
      "Post update returned no rows. Check author ownership and RLS policies."
    );

    return {
      error: "Post not found or you cannot edit it.",
    };
  }

  revalidatePath("/home");
  revalidatePath(`/posts/${postId}`);

  return { success: true };
}
