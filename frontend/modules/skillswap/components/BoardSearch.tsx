"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { SEARCH_TERM_LENGTH, type SearchField } from "../search";
import styles from "../skillswap.module.css";

const MODES = [
  { field: "teach", label: "I want to learn", hint: "What do you want to learn? e.g. Python" },
  { field: "learn", label: "I can teach", hint: "What can you teach? e.g. French" },
] as const;

/**
 * The board's search. "I want to learn" looks at what others can teach and
 * "I can teach" at what others want to learn; the address keeps the same
 * `in` and `q` it always had. Radios, so it works without JavaScript; the
 * placeholder follows the mode.
 */
export function BoardSearchForm({ q, field }: { q: string; field: SearchField }) {
  const [mode, setMode] = useState<SearchField>(field);
  const hint = MODES.find((item) => item.field === mode)?.hint;

  return (
    <form action="/skillswap" role="search" aria-label="Search skill swaps" className={`${styles.card} plain-form`}>
      <fieldset className={styles.group}>
        <legend className="sr-only">Search for</legend>
        <div className={styles.switch}>
          {MODES.map((item) => (
            <label key={item.field} className={styles.switchItem}>
              <input type="radio" name="in" value={item.field} checked={mode === item.field} onChange={() => setMode(item.field)} />
              {item.label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className={styles.searchRow}>
        <label htmlFor="skillswap-q" className="sr-only">
          Skill
        </label>
        <input
          id="skillswap-q"
          name="q"
          type="search"
          dir="auto"
          defaultValue={q}
          maxLength={SEARCH_TERM_LENGTH}
          placeholder={hint}
          className={styles.search}
        />
        <button type="submit" aria-label="Search" title="Search" className={`${styles.pill} ${styles.primary} ${styles.searchButton} ${styles.btn}`}>
          <Search size={18} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>
    </form>
  );
}
