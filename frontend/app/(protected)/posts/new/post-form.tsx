
"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { createPost, POST_IMAGE_ALT_MAX, shrinkPostImage } from "@/modules/posts/client";

type Category = {
  id: number;
  name: string;
};

type PostFormProps = {
  categories: Category[];
  initialTitle?: string;
};

const TITLE_MAX = 200;
const BODY_MAX = 10000;
const subscribeHydration = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

export default function PostForm({
  categories,
  initialTitle = "",
}: PostFormProps) {
  const router = useRouter();
  const hydrated = useSyncExternalStore(subscribeHydration, clientReady, serverReady);

  const [title, setTitle] = useState(initialTitle);
  const [body, setBody] = useState("");
  const [category, setCategory] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  // The picked image, already shrunk in the browser, and its preview link.
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null);
  const [imageAlt, setImageAlt] = useState("");
  const [preparingImage, setPreparingImage] = useState(false);
  const imageInput = useRef<HTMLInputElement>(null);
  const latestPick = useRef(0);

  useEffect(() => () => {
    if (image) URL.revokeObjectURL(image.url);
  }, [image]);

  async function pickImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setError("");
    setImage(null);
    if (!file) return;
    const pick = ++latestPick.current;
    setPreparingImage(true);
    const blob = await shrinkPostImage(file);
    // A later pick replaced this one while it was being prepared.
    if (pick !== latestPick.current) return;
    setPreparingImage(false);
    if (!blob) {
      e.target.value = "";
      setError("That image can't be used. Choose a JPEG, PNG or WebP photo.");
      return;
    }
    setImage({ blob, url: URL.createObjectURL(blob) });
  }

  function removeImage() {
    latestPick.current++;
    setImage(null);
    setImageAlt("");
    if (imageInput.current) {
      imageInput.current.value = "";
      imageInput.current.focus();
    }
  }

  async function handleSubmit(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    if (loading) return;

    setError("");

    if (!title.trim()) {
      setError("Please enter a title.");
      return;
    }

    if (!body.trim()) {
      setError("Please enter post content.");
      return;
    }

    if (!category) {
      setError("Please select a category.");
      return;
    }

    setLoading(true);

    try {
      const result = await createPost(
        { title, body, category, imageAlt: image ? imageAlt : undefined },
        image?.blob ?? null
      );

      if (result.fieldErrors) {
        setError(
          Object.values(result.fieldErrors)[0] ??
            "Please check your inputs."
        );
        return;
      }

      if (result.error || !result.postId) {
        setError(
          result.error ?? "Unable to create post."
        );
        return;
      }

      router.push(`/posts/${result.postId}`);
    } catch {
      setError(
        "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="plain-form space-y-6"
    >
      <fieldset disabled={!hydrated} className="min-w-0 space-y-6">
        <legend className="sr-only">Post details</legend>
      <div>
        <label
          htmlFor="title"
          className="mb-2 block font-medium"
        >
          Title
        </label>

        <input
          id="title"
          name="title"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={TITLE_MAX}
          placeholder="Enter your post title"
          className="w-full rounded-lg border border-[var(--border)] p-3 text-inherit"
        />

        <p className="mt-1 text-right text-sm text-[var(--ink-soft)]">
          {title.length}/{TITLE_MAX}
        </p>
      </div>

      <div>
        <label
          htmlFor="category"
          className="mb-2 block font-medium"
        >
          Category
        </label>

        <select
          id="category"
          name="category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="w-full rounded-lg border border-[var(--border)] p-3 text-inherit"
        >
          <option value="">
            Select a category
          </option>

          {categories.map((item) => (
            <option
              key={item.id}
              value={item.name}
            >
              {item.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor="body"
          className="mb-2 block font-medium"
        >
          Content
        </label>

        <textarea
          id="body"
          name="body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={BODY_MAX}
          rows={8}
          placeholder="What would you like to share?"
          className="w-full rounded-lg border border-[var(--border)] p-3 text-inherit"
        />

        <p className="mt-1 text-right text-sm text-[var(--ink-soft)]">
          {body.length}/{BODY_MAX}
        </p>
      </div>

      <div>
        <label htmlFor="image" className="mb-2 block font-medium">
          Image <span className="font-normal text-[var(--ink-soft)]">(optional)</span>
        </label>

        <input
          ref={imageInput}
          id="image"
          name="image"
          type="file"
          accept="image/*"
          onChange={pickImage}
          aria-busy={preparingImage}
          className="block w-full text-sm file:mr-3 file:min-h-11 file:rounded-lg file:border-0 file:bg-[var(--maroon-100)] file:px-4 file:py-2 file:font-medium file:text-[var(--maroon)]"
        />
        {preparingImage && (
          <p role="status" className="mt-1 text-sm text-[var(--ink-soft)]">
            Preparing image...
          </p>
        )}

        {image ? (
          <div className="mt-3 space-y-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- a local preview (blob: link), nothing to optimize */}
            <img
              src={image.url}
              alt="Your image"
              className="max-h-64 max-w-full rounded-lg border border-[var(--border)] object-contain"
            />
            <button
              type="button"
              onClick={removeImage}
              className="min-h-11 rounded-lg border border-[var(--border)] px-4 py-2 text-sm font-medium"
            >
              Remove image
            </button>
            <div>
              <label htmlFor="imageAlt" className="mb-2 block text-sm font-medium">
                Describe the image <span className="font-normal text-[var(--ink-soft)]">(optional)</span>
              </label>
              <input
                id="imageAlt"
                name="imageAlt"
                type="text"
                value={imageAlt}
                onChange={(e) => setImageAlt(e.target.value)}
                maxLength={POST_IMAGE_ALT_MAX}
                className="w-full rounded-lg border border-[var(--border)] p-3 text-inherit"
              />
            </div>
          </div>
        ) : null}
      </div>

      {error && (
        <p
          role="alert"
          className="text-sm text-[var(--danger)]"
        >
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={loading || preparingImage || categories.length === 0}
        className="w-full rounded-lg bg-[var(--maroon)] px-5 py-3 font-medium text-white disabled:opacity-50 sm:w-auto"
      >
        {loading
          ? "Publishing..."
          : "Create post"}
      </button>
      </fieldset>
    </form>
  );
}
