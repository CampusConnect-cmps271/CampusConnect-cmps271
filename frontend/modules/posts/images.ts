import "server-only";
import { randomUUID } from "node:crypto";
import { log } from "@/modules/logging";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  POST_IMAGE_BUCKET,
  POST_IMAGE_TYPES,
  sniffPostImageType,
  type PostImageType,
  type StoredPostImage,
} from "./image-rules";

export type PostImageFile = { bytes: Uint8Array; type: PostImageType };

/** How many images a student may add in an hour, posted or not. */
export const POST_IMAGES_PER_HOUR = 60;
const HOUR_MS = 60 * 60 * 1000;
/** Objects are never overwritten (each name is new), so browsers may keep them. */
const CACHE_SECONDS = String(365 * 24 * 60 * 60);

/** An image file sent by the browser, checked: a JPEG, PNG or WebP no larger than `maxBytes`. */
export async function readPostImageFile(value: unknown, maxBytes: number): Promise<PostImageFile | { error: string }> {
  if (!(value instanceof Blob) || value.size === 0) return { error: "Choose an image file." };
  if (value.size > maxBytes) return { error: "The image is too large." };
  const bytes = new Uint8Array(await value.arrayBuffer());
  const type = sniffPostImageType(bytes);
  if (!type) return { error: "Choose a JPEG, PNG or WebP image." };
  return { bytes, type };
}

/**
 * Stores an image and its thumbnail in the student's folder, with the secret
 * key: students can't write to the bucket themselves, so every image passes
 * the checks above and the hourly limit here.
 */
export async function storePostImage(
  studentId: string,
  image: PostImageFile,
  thumbnail: PostImageFile,
): Promise<StoredPostImage | { error: string }> {
  const bucket = createAdminClient().storage.from(POST_IMAGE_BUCKET);

  // Each image is two objects (it and its thumbnail).
  const { data: recent, error: listError } = await bucket.list(studentId, {
    limit: POST_IMAGES_PER_HOUR * 2 + 1,
    sortBy: { column: "created_at", order: "desc" },
  });
  if (listError) {
    log.error("posts.image.list_failure", { message: listError.message }, { userId: studentId });
    return { error: "Unable to add the image. Please try again." };
  }
  const since = Date.now() - HOUR_MS;
  const lastHour = (recent ?? []).filter((object) => object.created_at && Date.parse(object.created_at) > since).length;
  if (lastHour >= POST_IMAGES_PER_HOUR * 2) {
    return { error: "You've added a lot of images in the last hour. Try again later." };
  }

  const id = randomUUID();
  const path = `${studentId}/${id}.${POST_IMAGE_TYPES[image.type]}`;
  const thumbPath = `${studentId}/${id}.thumb.${POST_IMAGE_TYPES[thumbnail.type]}`;
  const upload = (name: string, file: PostImageFile) =>
    bucket.upload(name, file.bytes, { contentType: file.type, cacheControl: CACHE_SECONDS, upsert: false });
  const results = await Promise.all([upload(path, image), upload(thumbPath, thumbnail)]);
  const failed = results.find((result) => result.error)?.error;
  if (failed) {
    log.error("posts.image.upload_failure", { message: failed.message }, { userId: studentId });
    await bucket.remove([path, thumbPath]);
    return { error: "Unable to add the image. Please try again." };
  }
  return { path, thumbPath };
}

/** Removes a student's own image and thumbnail that are on no post (Storage's RLS: own folder only). */
export async function discardOwnPostImage(paths: string[]): Promise<void> {
  const client = await createClient();
  const { error } = await client.storage.from(POST_IMAGE_BUCKET).remove(paths);
  if (error) log.warn("posts.image.discard_failure", { message: error.message });
}

/** How long a signed link lasts, and how long the server hands out the same one. */
const LINK_SECONDS = 60 * 60;
const REUSE_MS = 45 * 60 * 1000;
const MAX_REMEMBERED = 5000;
const remembered = new Map<string, { url: string; until: number }>();

/**
 * Signed links to these images, by path. Signing happens as the signed-in
 * student, so Storage signs only images of posts they can see; an image
 * without a link is simply not shown.
 *
 * A link is reused for 45 minutes (it lasts an hour), so a browser that saw
 * an image recently loads it from its cache instead of again. Reuse across
 * students is safe because every path here comes from a read that RLS already
 * limited to posts the student can see.
 */
export async function signPostImages(paths: (string | null | undefined)[]): Promise<Map<string, string>> {
  const links = new Map<string, string>();
  const now = Date.now();
  const missing: string[] = [];
  for (const path of new Set(paths)) {
    if (!path) continue;
    const known = remembered.get(path);
    if (known && known.until > now) links.set(path, known.url);
    else missing.push(path);
  }
  if (missing.length === 0) return links;

  const client = await createClient();
  const { data, error } = await client.storage.from(POST_IMAGE_BUCKET).createSignedUrls(missing, LINK_SECONDS);
  if (error) {
    log.warn("posts.image.sign_failure", { count: missing.length, message: error.message });
    return links;
  }
  for (const item of data) {
    if (!item.path || !item.signedUrl) continue;
    links.set(item.path, item.signedUrl);
    if (remembered.size >= MAX_REMEMBERED) remembered.delete(remembered.keys().next().value!);
    remembered.set(item.path, { url: item.signedUrl, until: now + REUSE_MS });
  }
  return links;
}
