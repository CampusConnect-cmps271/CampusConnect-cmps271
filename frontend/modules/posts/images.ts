import "server-only";
import { randomUUID } from "node:crypto";
import { log } from "@/modules/logging";
import type { createClient } from "@/lib/supabase/server";
import {
  POST_IMAGE_BUCKET,
  POST_IMAGE_LINK_SECONDS,
  POST_IMAGE_MAX_BYTES,
  POST_IMAGE_TYPES,
  sniffPostImageType,
  type PostImageType,
} from "./image-rules";

type Client = Awaited<ReturnType<typeof createClient>>;
export type PostImageFile = { bytes: Uint8Array; type: PostImageType };

/** The image sent with a new post, checked: a JPEG, PNG or WebP of at most 2 MB. */
export async function readPostImage(value: unknown): Promise<PostImageFile | { error: string }> {
  if (!(value instanceof Blob) || value.size === 0) return { error: "Choose an image file." };
  if (value.size > POST_IMAGE_MAX_BYTES) return { error: "The image is too large. Choose one under 2 MB." };
  const bytes = new Uint8Array(await value.arrayBuffer());
  const type = sniffPostImageType(bytes);
  if (!type) return { error: "Choose a JPEG, PNG or WebP image." };
  return { bytes, type };
}

/** Where a new image goes: the author's folder, under a name nobody can guess. */
export function newPostImagePath(authorId: string, type: PostImageType): string {
  return `${authorId}/${randomUUID()}.${POST_IMAGE_TYPES[type]}`;
}

/** Uploads a checked image as the signed-in student (Storage's RLS applies). */
export async function uploadPostImage(client: Client, path: string, image: PostImageFile): Promise<boolean> {
  const { error } = await client.storage
    .from(POST_IMAGE_BUCKET)
    .upload(path, image.bytes, { contentType: image.type, upsert: false });
  if (error) log.error("posts.image.upload_failure", { message: error.message });
  return !error;
}

/** Removes an image whose post could not be created. */
export async function removePostImage(client: Client, path: string): Promise<void> {
  const { error } = await client.storage.from(POST_IMAGE_BUCKET).remove([path]);
  if (error) log.warn("posts.image.cleanup_failure", { message: error.message });
}

/**
 * Signed links to these images, by path, made as the signed-in student, so
 * Storage signs only images of posts they can see. An image without a link is
 * simply not shown.
 */
export async function signPostImages(client: Client, paths: (string | null | undefined)[]): Promise<Map<string, string>> {
  const links = new Map<string, string>();
  const unique = [...new Set(paths.filter((path): path is string => Boolean(path)))];
  if (unique.length === 0) return links;
  const { data, error } = await client.storage.from(POST_IMAGE_BUCKET).createSignedUrls(unique, POST_IMAGE_LINK_SECONDS);
  if (error) {
    log.warn("posts.image.sign_failure", { count: unique.length, message: error.message });
    return links;
  }
  for (const item of data) if (item.path && item.signedUrl) links.set(item.path, item.signedUrl);
  return links;
}
