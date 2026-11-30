import { POST_IMAGE_MAX_BYTES, POST_IMAGE_MAX_SIDE, POST_THUMB_MAX_BYTES, POST_THUMB_MAX_SIDE } from "./image-rules";

/** Larger files than this are not even opened: no photo needs it. */
const MAX_PICKED_BYTES = 40 * 1024 * 1024;

export type ShrunkPostImage = { image: Blob; thumbnail: Blob };

/** The bitmap redrawn at most `maxSide` px on its longest side, as a JPEG under `maxBytes`. */
async function drawJpeg(bitmap: ImageBitmap, maxSide: number, maxBytes: number, qualities: number[]): Promise<Blob | null> {
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) return null;
  // JPEG has no transparency: a transparent PNG gets white, not black.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  for (const quality of qualities) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (blob && blob.size <= maxBytes) return blob;
  }
  return null;
}

/**
 * A photo a student picked for a post, redrawn in the browser twice from one
 * decode: at most 1600 px (the image) and 640 px (the thumbnail the feed and
 * the post's image grid load), both JPEG. Redrawing keeps only the pixels, so
 * the location and other details phones store in a photo never leave the
 * device. Null when the browser can't read the file as an image (or it is far
 * too large to try).
 */
export async function shrinkPostImage(file: File): Promise<ShrunkPostImage | null> {
  if (file.size === 0 || file.size > MAX_PICKED_BYTES) return null;
  let bitmap: ImageBitmap;
  try {
    // Applies the photo's own rotation, so phone photos stay upright.
    bitmap = await createImageBitmap(file);
  } catch {
    return null;
  }
  try {
    const image = await drawJpeg(bitmap, POST_IMAGE_MAX_SIDE, POST_IMAGE_MAX_BYTES, [0.85, 0.7, 0.5]);
    const thumbnail = image && (await drawJpeg(bitmap, POST_THUMB_MAX_SIDE, POST_THUMB_MAX_BYTES, [0.78, 0.6, 0.4]));
    return image && thumbnail ? { image, thumbnail } : null;
  } finally {
    bitmap.close();
  }
}
