import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

/**
 * The post at /posts/[id], as RLS lets the student see it. Memoised per
 * request: layout.tsx checks it before the loading screen starts, and the
 * page reads the same row.
 */
export const readPost = cache(async (id: string) => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("posts")
    // Its images come in the same request, in order (RLS limits them like the post).
    .select("id, author_id, title, body, category, status, created_at, edited_at, post_images(position, path, thumb_path)")
    .eq("id", id)
    .order("position", { referencedTable: "post_images" })
    .maybeSingle();
  return { post: data, error };
});

/** Deleted posts are gone for everyone, their author included. */
export const isGone = (post: { status: string } | null) => !post || post.status === "deleted";
