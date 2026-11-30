"use client";

import { useEffect, useRef, useState } from "react";
import {
  discardPostImage,
  POST_IMAGES_MAX,
  shrinkPostImage,
  uploadPostImage,
  type StoredPostImage,
} from "@/modules/posts/client";

export type PickedImages = { images: StoredPostImage[]; busy: boolean };

type Item = {
  key: number;
  /** The thumbnail, shown while writing. */
  preview: string;
  status: "uploading" | "ready" | "failed";
  stored?: StoredPostImage;
};

const CANT_USE = "That image can't be used. Choose a JPEG, PNG or WebP photo.";

/**
 * Up to 10 images for a new post. Each is shrunk in the browser and uploaded
 * as soon as it is picked, so publishing doesn't wait; removing one deletes
 * its upload. Reports the uploaded images, in order, and whether any are
 * still on their way.
 */
export function PostImagesPicker({ onChange }: { onChange: (picked: PickedImages) => void }) {
  const [items, setItems] = useState<Item[]>([]);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const nextKey = useRef(0);
  // Taken synchronously, so picks in quick succession can't pass the limit.
  const slotsUsed = useRef(0);
  const removed = useRef(new Set<number>());
  const previews = useRef(new Set<string>());

  useEffect(() => {
    onChange({
      images: items.flatMap((item) => (item.status === "ready" && item.stored ? [item.stored] : [])),
      busy: preparing || items.some((item) => item.status === "uploading"),
    });
  }, [items, preparing, onChange]);

  useEffect(() => {
    const urls = previews.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  async function upload(key: number, image: Blob, thumbnail: Blob) {
    const form = new FormData();
    form.append("image", image, "image.jpg");
    form.append("thumbnail", thumbnail, "thumbnail.jpg");
    const result = await uploadPostImage(form).catch(() => ({ error: "Unable to add the image. Please try again." }));
    if (removed.current.has(key)) {
      if (!("error" in result)) void discardPostImage(result);
      return;
    }
    if ("error" in result) setError(result.error);
    setItems((current) =>
      current.map((item) =>
        item.key !== key ? item : "error" in result ? { ...item, status: "failed" } : { ...item, status: "ready", stored: result },
      ),
    );
  }

  async function pick(event: React.ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])];
    event.target.value = "";
    setError("");
    if (files.length === 0) return;
    setPreparing(true);
    for (const file of files) {
      if (slotsUsed.current >= POST_IMAGES_MAX) {
        setError(`A post can have up to ${POST_IMAGES_MAX} images.`);
        break;
      }
      slotsUsed.current++;
      const shrunk = await shrinkPostImage(file);
      if (!shrunk) {
        slotsUsed.current--;
        setError(CANT_USE);
        continue;
      }
      const key = nextKey.current++;
      const preview = URL.createObjectURL(shrunk.thumbnail);
      previews.current.add(preview);
      setItems((current) => [...current, { key, preview, status: "uploading" }]);
      void upload(key, shrunk.image, shrunk.thumbnail);
    }
    setPreparing(false);
  }

  function remove(item: Item) {
    removed.current.add(item.key);
    slotsUsed.current--;
    if (item.stored) void discardPostImage(item.stored);
    URL.revokeObjectURL(item.preview);
    previews.current.delete(item.preview);
    setItems((current) => current.filter((other) => other.key !== item.key));
    setError("");
    input.current?.focus();
  }

  const uploading = preparing || items.some((item) => item.status === "uploading");

  return (
    <div>
      <label htmlFor="images" className="mb-2 block font-medium">
        Images <span className="font-normal text-[var(--ink-soft)]">(optional, up to {POST_IMAGES_MAX})</span>
      </label>

      <input
        ref={input}
        id="images"
        name="images"
        type="file"
        accept="image/*"
        multiple
        onChange={pick}
        disabled={items.length >= POST_IMAGES_MAX}
        className="block w-full text-sm file:mr-3 file:min-h-11 file:rounded-lg file:border-0 file:bg-[var(--maroon-100)] file:px-4 file:py-2 file:font-medium file:text-[var(--maroon)]"
      />

      {items.length > 0 && (
        <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
          {items.map((item, index) => (
            <li key={item.key} className="min-w-0">
              <div className="relative aspect-square overflow-hidden rounded-lg border border-[var(--border)] bg-black/5">
                {/* eslint-disable-next-line @next/next/no-img-element -- a local preview (blob: link), nothing to optimize */}
                <img src={item.preview} alt={`Image ${index + 1}`} className="h-full w-full object-cover" />
                {item.status !== "ready" && (
                  <span className="absolute inset-x-0 bottom-0 bg-black/70 px-1 py-0.5 text-center text-xs text-white">
                    {item.status === "uploading" ? "Uploading..." : "Upload failed"}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => remove(item)}
                aria-label={`Remove image ${index + 1}`}
                className="mt-1 min-h-11 w-full rounded-lg border border-[var(--border)] px-2 text-sm font-medium"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}

      <p role="status" className="mt-1 text-sm text-[var(--ink-soft)]">
        {uploading ? "Uploading images..." : ""}
      </p>
      {error && (
        <p role="alert" className="mt-1 text-sm text-[var(--danger)]">
          {error}
        </p>
      )}
    </div>
  );
}
