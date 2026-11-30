"use server";

import { z } from "zod";
import { requireUser } from "@/modules/auth";
import { createClient } from "@/lib/supabase/server";
import { checkContentRestrictions } from "@/modules/moderation";
import { POST_IMAGE_ALT_MAX } from "./image-rules";
import { newPostImagePath, readPostImage, removePostImage, uploadPostImage } from "./images";
import { postSchema } from "./schema";

export type CreatePostResult = {
  error?: string;
  fieldErrors?: Record<string, string>;
  postId?: string;
};

const imageAltSchema = z
  .string()
  .trim()
  .max(POST_IMAGE_ALT_MAX, `Keep the image description under ${POST_IMAGE_ALT_MAX} characters.`)
  .optional();

/**
 * Creates a post, with an optional image (a JPEG, PNG or WebP of at most
 * 2 MB, which the browser has already shrunk) and its optional description.
 */
export async function createPost(
  input: unknown,
  image?: unknown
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

  const picture = image == null ? null : await readPostImage(image);
  if (picture && "error" in picture) {
    return { fieldErrors: { image: picture.error } };
  }
  const alt = imageAltSchema.safeParse(
    input && typeof input === "object" && "imageAlt" in input ? input.imageAlt : undefined
  );
  if (!alt.success) {
    return { fieldErrors: { imageAlt: alt.error.issues[0].message } };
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

  const imagePath = picture ? newPostImagePath(user.id, picture.type) : null;
  if (picture && imagePath && !(await uploadPostImage(supabase, imagePath, picture))) {
    return { error: "Unable to upload the image. Please try again." };
  }

  const { data, error } = await supabase
    .from("posts")
    .insert({
      author_id: user.id,
      title: validation.data.title,
      body: validation.data.body,
      category: validation.data.category,
      // Only with an image, so a post without one never depends on these columns.
      ...(imagePath ? { image_path: imagePath, image_alt: alt.data || null } : {}),
    })
    .select("id")
    .single();

  if (error || !data) {
    if (imagePath) await removePostImage(supabase, imagePath);
    return {
      error: "Unable to create post. Please try again.",
    };
  }

  return { postId: data.id };
}
