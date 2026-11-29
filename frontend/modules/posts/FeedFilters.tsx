"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SlidersHorizontal } from "lucide-react";

type FeedFiltersProps = {
  categories: string[];
  selectedCategory: string;
  sort: "newest" | "top";
};

/**
 * The feed's category and sort filters behind one icon button. A choice
 * applies as soon as it changes. Escape or a click outside closes the menu.
 */
export function FeedFilters({ categories, selectedCategory, sort }: FeedFiltersProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const active = Boolean(selectedCategory) || sort !== "newest";

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  function apply(next: { category?: string; sort?: string }) {
    const params = new URLSearchParams();
    const nextCategory = next.category ?? selectedCategory;
    const nextSort = next.sort ?? sort;
    if (nextCategory) params.set("category", nextCategory);
    if (nextSort !== "newest") params.set("sort", nextSort);
    const query = params.toString();
    router.push(query ? `/home?${query}` : "/home");
  }

  const select =
    "w-full rounded-lg border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--ink)]";

  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        aria-label={active ? "Filters (active)" : "Filters"}
        title="Filters"
        aria-expanded={open}
        aria-controls="feed-filters"
        onClick={() => setOpen((value) => !value)}
        className="relative inline-flex items-center justify-center rounded-lg border border-[var(--border)] bg-white px-3 py-2"
      >
        <SlidersHorizontal size={18} aria-hidden="true" />
        {active && (
          <span
            aria-hidden="true"
            className="absolute -right-1 -top-1 size-2.5 rounded-full bg-[var(--maroon)]"
          />
        )}
      </button>

      {open && (
        <div
          id="feed-filters"
          role="group"
          aria-label="Filter posts"
          className="absolute right-0 z-20 mt-2 w-60 space-y-3 rounded-xl border border-[var(--border)] bg-white p-4 shadow-lg"
        >
          <div>
            <label htmlFor="category" className="mb-1 block text-sm font-medium">
              Category
            </label>
            <select
              id="category"
              value={selectedCategory}
              onChange={(event) => apply({ category: event.target.value })}
              className={select}
            >
              <option value="">All categories</option>
              {categories.map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sort" className="mb-1 block text-sm font-medium">
              Sort by
            </label>
            <select
              id="sort"
              value={sort}
              onChange={(event) => apply({ sort: event.target.value })}
              className={select}
            >
              <option value="newest">Newest</option>
              <option value="top">Top</option>
            </select>
          </div>
        </div>
      )}
    </div>
  );
}
