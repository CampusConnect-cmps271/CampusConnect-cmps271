"use server";

import { requireUser } from "@/modules/auth";
import { isOwnPostImage, POST_IMAGE_MAX_BYTES, POST_THUMB_MAX_BYTES, type StoredPostImage } from "./image-rules";
import { discardOwnPostImage, readPostImageFile, storePostImage } from "./images";

/**
 * Stores one image for a post being written: the browser sends it, already
 * shrunk, with its thumbnail as soon as the student picks it, so publishing
 * doesn't wait for uploads. createPost then attaches the returned names.
 */
export async function uploadPostImage(formData: FormData): Promise<StoredPostImage | { error: string }> {
  const user = await requireUser();
  const image = await readPostImageFile(formData.get("image"), POST_IMAGE_MAX_BYTES);
  if ("error" in image) return image;
  const thumbnail = await readPostImageFile(formData.get("thumbnail"), POST_THUMB_MAX_BYTES);
  if ("error" in thumbnail) return { error: "Choose a JPEG, PNG or WebP image." };
  return storePostImage(user.id, image, thumbnail);
}

/** Removes an image the student took off a post before publishing it. */
export async function discardPostImage(image: StoredPostImage): Promise<void> {
  const user = await requireUser();
  if (!isOwnPostImage(user.id, image?.path, image?.thumbPath)) return;
  await discardOwnPostImage([image.path, image.thumbPath]);
}
