"use client";

import { useRouter } from "next/navigation";

type FeedControlsProps = {
  categories: string[];
  selectedCategory: string;
  sort: "newest" | "top";
};

/**
 * One row for the home feed: search, category and sort. Search runs on Enter
 * (a plain GET form to /search, so it works without JavaScript); the two
 * selects apply as soon as they change.
 */
export function FeedControls({ categories, selectedCategory, sort }: FeedControlsProps) {
  const router = useRouter();

  function apply(next: { category?: string; sort?: string }) {
    const params = new URLSearchParams();
    const nextCategory = next.category ?? selectedCategory;
    const nextSort = next.sort ?? sort;
    if (nextCategory) params.set("category", nextCategory);
    if (nextSort !== "newest") params.set("sort", nextSort);
    const query = params.toString();
    router.push(query ? `/home?${query}` : "/home");
  }

  return (
    <div className="feed-controls">
      <form action="/search" method="get" role="search" aria-label="Search campus posts" className="feed-search">
        <label className="sr-only" htmlFor="post-search">Search posts by keyword</label>
        <input
          id="post-search"
          name="q"
          type="search"
          dir="auto"
          maxLength={200}
          placeholder="Search posts · ابحث في المنشورات"
        />
      </form>

      <label className="sr-only" htmlFor="category">Filter by category</label>
      <select
        id="category"
        value={selectedCategory}
        onChange={(event) => apply({ category: event.target.value })}
      >
        <option value="">All categories</option>
        {categories.map((name) => (
          <option key={name} value={name}>{name}</option>
        ))}
      </select>

      <label className="sr-only" htmlFor="sort">Sort posts</label>
      <select
        id="sort"
        value={sort}
        onChange={(event) => apply({ sort: event.target.value })}
      >
        <option value="newest">Newest</option>
        <option value="top">Top</option>
      </select>
    </div>
  );
}
