"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import styles from "../communities-page.module.css";

/**
 * "Post in [community]": picks one of the communities the student can post
 * in and opens its post form.
 */
export function WritePostPicker({ communities }: { communities: readonly { slug: string; name: string }[] }) {
  const router = useRouter();
  const [slug, setSlug] = useState(communities[0]?.slug ?? "");

  if (communities.length === 0) {
    return <p className={styles.joinNote}>Join a community to post in it.</p>;
  }

  function open(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (slug) router.push(`/communities/${slug}/new`);
  }

  return (
    <form onSubmit={open} aria-label="Write a post" className={`${styles.composer} plain-form`} style={{ padding: 0 }}>
      <label htmlFor="write-post-in" className={styles.label}>
        Post in
        <select id="write-post-in" value={slug} onChange={(event) => setSlug(event.target.value)} className={styles.field}>
          {communities.map((community) => (
            <option key={community.slug} value={community.slug}>
              {community.name}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className={`${styles.pill} ${styles.tall} ${styles.primary} ${styles.btn}`}>
        Write a post
      </button>
    </form>
  );
}
