/**
 * The limits on a post's images, shared by the browser (which shrinks each
 * photo and makes its thumbnail before sending them) and the server (which
 * checks what arrives). The "post-images" bucket enforces the type and the
 * 2 MB size itself too (20261130140000), and post_images the 10 per post
 * (20261130160000).
 */
export const POST_IMAGE_BUCKET = "post-images";
export const POST_IMAGES_MAX = 10;
export const POST_IMAGE_MAX_BYTES = 2 * 1024 * 1024;
/** The longest side, in pixels, the browser shrinks a photo to. */
export const POST_IMAGE_MAX_SIDE = 1600;
/** The thumbnail the feed and a post's image grid show. */
export const POST_THUMB_MAX_SIDE = 640;
export const POST_THUMB_MAX_BYTES = 300 * 1024;

export const POST_IMAGE_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;

export type PostImageType = keyof typeof POST_IMAGE_TYPES;

/** An image the server stored for a post being written, and its thumbnail. */
export type StoredPostImage = { path: string; thumbPath: string };

/**
 * The image type from a file's first bytes, or null when it is none of the
 * three. The bytes decide, not the file's name or declared type.
 */
export function sniffPostImageType(bytes: Uint8Array): PostImageType | null {
  const starts = (...values: number[]) => values.every((value, index) => bytes[index] === value);
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

const IMAGE_NAME = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(jpg|png|webp)$/;
const THUMB_NAME = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.thumb\.(jpg|png|webp)$/;

/**
 * Whether an image and thumbnail name pair is one the server stored for this
 * student: <student>/<id>.<ext> and <student>/<id>.thumb.<ext>.
 */
export function isOwnPostImage(studentId: string, path: unknown, thumbPath: unknown): boolean {
  const folder = `${studentId}/`;
  if (typeof path !== "string" || typeof thumbPath !== "string") return false;
  if (!path.startsWith(folder) || !thumbPath.startsWith(folder)) return false;
  const image = IMAGE_NAME.exec(path.slice(folder.length));
  const thumbnail = THUMB_NAME.exec(thumbPath.slice(folder.length));
  return Boolean(image && thumbnail && image[1] === thumbnail[1]);
}
