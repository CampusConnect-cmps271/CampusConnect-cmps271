"use server";

import { z } from "zod";
import { requireUser } from "@/modules/auth";
import { createClient } from "@/lib/supabase/server";
import { checkContentRestrictions } from "@/modules/moderation";
import { isOwnPostImage, POST_IMAGES_MAX } from "./image-rules";
import { postSchema } from "./schema";

export type CreatePostResult = {
  error?: string;
  fieldErrors?: Record<string, string>;
  postId?: string;
};

const imagesSchema = z
  .array(z.object({ path: z.string(), thumbPath: z.string() }))
  .max(POST_IMAGES_MAX, `A post can have up to ${POST_IMAGES_MAX} images.`)
  .optional();

/**
 * Creates a post, with up to 10 images the browser has already uploaded
 * through uploadPostImage (their names come back in `images`).
 */
export async function createPost(
  input: unknown
): Promise<CreatePostResult> {
  const user = await requireUser();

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

  const images = imagesSchema.safeParse(
    input && typeof input === "object" && "images" in input ? input.images : undefined
  );
  if (!images.success) {
    return { fieldErrors: { images: images.error.issues[0].message } };
  }
  const attached = images.data ?? [];
  if (attached.some((image) => !isOwnPostImage(user.id, image.path, image.thumbPath))) {
    return { fieldErrors: { images: "Add the images again, then publish." } };
  }

  const restriction = await checkContentRestrictions({
    userId: user.id,
    contentType: "post",
    title: validation.data.title,
    body: validation.data.body,
  });

  if (!restriction.allowed) {
    return { error: restriction.message };
  }

  const supabase = await createClient();

  // With images, the post and its images go in one request, all or nothing.
  const { data, error } = attached.length
    ? await supabase
        .rpc("create_post_with_images", {
          p_title: validation.data.title,
          p_body: validation.data.body,
          p_category: validation.data.category,
          p_paths: attached.map((image) => image.path),
          p_thumb_paths: attached.map((image) => image.thumbPath),
        })
        .then(({ data, error }) => ({ data: typeof data === "string" ? { id: data } : null, error }))
    : await supabase
        .from("posts")
        .insert({
          author_id: user.id,
          title: validation.data.title,
          body: validation.data.body,
          category: validation.data.category,
        })
        .select("id")
        .single();

  if (error || !data) {
    return {
      error: "Unable to create post. Please try again.",
    };
  }

  return { postId: data.id };
}
