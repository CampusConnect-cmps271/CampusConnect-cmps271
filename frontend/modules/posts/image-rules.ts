/**
 * The limits on a post's image, shared by the browser (which shrinks the photo
 * before sending it) and the server (which checks what arrives). The
 * "post-images" bucket enforces the same type and size (20261130140000).
 */
export const POST_IMAGE_BUCKET = "post-images";
export const POST_IMAGE_MAX_BYTES = 2 * 1024 * 1024;
/** The longest side, in pixels, the browser shrinks a photo to. */
export const POST_IMAGE_MAX_SIDE = 1600;
export const POST_IMAGE_ALT_MAX = 200;
/** How long a signed link to an image lasts, in seconds. */
export const POST_IMAGE_LINK_SECONDS = 60 * 60;

export const POST_IMAGE_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;

export type PostImageType = keyof typeof POST_IMAGE_TYPES;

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
