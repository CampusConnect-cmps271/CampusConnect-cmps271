"use client";

import Link from "next/link";
import { Search } from "lucide-react";
import { useEffect, useRef } from "react";
import styles from "./post-search.module.css";

/** `compact` is the bare input and button used on the home feed: no card, visible label or helper text. */
export function PostSearchForm({ query = "", showClear = false, compact = false, backHref }: { query?: string; showClear?: boolean; compact?: boolean; backHref?: string }) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    let frame = 0;
    const restore = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => form.current?.reset());
    };
    const onPageShow = (event: PageTransitionEvent) => { if (event.persisted) restore(); };
    // Normal first loads must preserve typing that started before hydration.
    // Only history restoration can have stale values belonging to another URL.
    const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (navigation?.type === "back_forward") restore();
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("popstate", restore);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("popstate", restore);
    };
  }, [query]);
  return <form ref={form} action="/search" method="get" role="search" aria-label="Search campus posts" className={compact ? `${styles.form} ${styles.compact}` : styles.form}>
    <div className={styles.field}>
      <label htmlFor="post-search" className="sr-only">Search posts by keyword</label>
      <div className={styles.row}>
        {backHref && <Link href={backHref} aria-label="Back to feed" title="Back to feed" className={styles.back}>←</Link>}
        <input id="post-search" name="q" type="search" dir="auto" defaultValue={query}
          placeholder="e.g. library hours or المكتبة" aria-describedby={compact ? undefined : "post-search-hint"} />
        <button type="submit" className={styles.primary} aria-label="Search posts" title="Search posts"><Search size={18} aria-hidden="true" /></button>
        {showClear && <Link href="/search" aria-label="Clear search" className={styles.clear} onClick={() => form.current?.reset()}>Clear</Link>}
      </div>
      {!compact && <p id="post-search-hint" className={styles.hint}>Search English or Arabic keywords. All words must match. Uses up to 200 characters.</p>}
    </div>
  </form>;
}
