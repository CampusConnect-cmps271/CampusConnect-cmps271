"use client";

import { Search } from "lucide-react";
import { COMMUNITY_TOPICS, TOPIC_LABELS } from "../schema";
import type { DirectorySearch } from "../search";
import styles from "../communities-page.module.css";

/**
 * The Find communities controls. Search runs on Enter or the icon; the topic
 * and sort apply as soon as they change. Without JavaScript the icon still submits.
 */
export function FindForm({ search, postsAll }: { search: DirectorySearch; postsAll: boolean }) {
  const apply = (event: React.ChangeEvent<HTMLSelectElement>) => event.currentTarget.form?.requestSubmit();

  return (
    <form action="/communities" role="search" aria-label="Communities" className={`${styles.card} ${styles.finder} plain-form`}>
      <input type="hidden" name="view" value="find" />
      {postsAll ? <input type="hidden" name="posts" value="all" /> : null}
      <div className={styles.searchRow}>
        <input
          name="q"
          type="search"
          dir="auto"
          aria-label="Search communities"
          defaultValue={search.q}
          maxLength={80}
          placeholder="Search by name or description"
          className={`${styles.field} ${styles.search}`}
        />
        <button type="submit" aria-label="Search" title="Search" className={`${styles.pill} ${styles.tall} ${styles.primary} ${styles.btn}`}>
          <Search size={18} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>
      <div className={styles.selects}>
        <label htmlFor="community-topic" className={styles.label}>
          Topic
          <select id="community-topic" name="topic" defaultValue={search.topic ?? ""} onChange={apply} className={styles.field}>
            <option value="">All topics</option>
            {COMMUNITY_TOPICS.map((topic) => (
              <option key={topic} value={topic}>
                {TOPIC_LABELS[topic]}
              </option>
            ))}
          </select>
        </label>
        <label htmlFor="community-sort" className={styles.label}>
          Sort by
          <select id="community-sort" name="sort" defaultValue={search.sort} onChange={apply} className={styles.field}>
            <option value="members">Most members</option>
            <option value="active">Recent activity</option>
          </select>
        </label>
      </div>
    </form>
  );
}
