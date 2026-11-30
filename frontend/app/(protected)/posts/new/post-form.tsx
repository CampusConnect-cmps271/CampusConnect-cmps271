"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Send } from "lucide-react";
import { createPost } from "@/modules/posts/client";
import { PostImagesPicker, type PickedImages } from "./post-images-picker";
import { CATEGORY_TONES, FALLBACK_TONE } from "@/modules/posts/client";
import styles from "./new-post.module.css";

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
  // Images uploaded while the student writes (post-images-picker.tsx).
  const [picked, setPicked] = useState<PickedImages>({ images: [], busy: false });
  const [discarding, setDiscarding] = useState(false);

  const missing = [
    !category && "a category",
    !title.trim() && "a title",
    !body.trim() && "details",
  ].filter(Boolean);
  const blocked = missing.length > 0 || loading || picked.busy || categories.length === 0;
  // Something the student typed or chose, beyond a title prefilled from a search.
  const dirty = Boolean(category) || body.length > 0 || title !== initialTitle;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (blocked) return;

    setError("");
    setLoading(true);

    try {
      const result = await createPost({ title, body, category, images: picked.images });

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
    <form onSubmit={handleSubmit} className={`${styles.card} plain-form`}>
      <fieldset disabled={!hydrated} className={styles.fields}>
        <fieldset className={styles.chips}>
          <legend className={styles.legend}>Category</legend>
          {categories.map((item) => {
            const tone = CATEGORY_TONES[item.name] ?? FALLBACK_TONE;
            const on = category === item.name;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setCategory(item.name)}
                aria-pressed={on}
                className={`${styles.chip} ${styles.btn}`}
                style={{
                  borderColor: on ? tone.tagInk : "transparent",
                  background: tone.card,
                  color: tone.tagInk,
                }}
              >
                {on ? "✓ " : ""}
                {item.name}
              </button>
            );
          })}
        </fieldset>

        <label className={styles.label}>
          <span className={styles.labelRow}>
            <span>Title</span>
            <span className={styles.count}>{title.length}/{TITLE_MAX}</span>
          </span>
          <input
            name="title"
            type="text"
            aria-label="Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={TITLE_MAX}
            dir="auto"
            placeholder="e.g. Where can I practise boxing on campus?"
            className={styles.field}
          />
        </label>

        <label className={styles.label}>
          <span className={styles.labelRow}>
            <span>Details</span>
            <span className={styles.count}>{body.length}/{BODY_MAX}</span>
          </span>
          <textarea
            name="body"
            aria-label="Details"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={BODY_MAX}
            rows={7}
            dir="auto"
            placeholder="Add anything that helps people answer"
            className={`${styles.field} ${styles.area}`}
          />
        </label>

        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}

        {discarding && (
          <div role="alert" className={styles.confirm}>
            <span className={styles.confirmText}>Discard this post?</span>
            <div className={styles.confirmButtons}>
              <button
                type="button"
                onClick={() => setDiscarding(false)}
                className={`${styles.small} ${styles.white} ${styles.btn}`}
              >
                Keep editing
              </button>
              <button
                type="button"
                onClick={() => router.push("/home")}
                className={`${styles.small} ${styles.danger} ${styles.btn}`}
              >
                Discard
              </button>
            </div>
          </div>
        )}

        <PostImagesPicker onChange={setPicked} />

        <div className={styles.footer}>
          <span role="status" className={`${styles.status} sr-only`}>
            {missing.length > 0 ? `Still needed: ${missing.join(", ")}` : "Ready to publish"}
          </span>
          <button
            type="button"
            disabled={loading}
            onClick={() => (dirty ? setDiscarding(true) : router.push("/home"))}
            className={`${styles.action} ${styles.cancel} ${styles.btn}`}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={blocked}
            aria-label={loading ? "Publishing…" : "Publish post"}
            title="Publish post"
            className={`${styles.action} ${blocked ? styles.sendOff : styles.send} ${styles.btn}`}
          >
            <Send size={18} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
      </fieldset>
    </form>
  );
}
