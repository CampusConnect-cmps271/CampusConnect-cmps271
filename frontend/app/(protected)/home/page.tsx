
import type { Metadata } from "next";
import { AppShell } from "@/components/AppShell";
import Link from "next/link";
import { requireUser } from "@/modules/auth";
import {
  getFeedPosts,
  POSTS_PER_PAGE,
} from "@/modules/posts/feed";
import { FeedControls } from "@/modules/posts/FeedControls";

export const metadata: Metadata = {
  title: "Home · CampusConnect",
};

type HomePageProps = {
  searchParams: Promise<{
    page?: string;
    sort?: string;
    category?: string;
  }>;
};

export default async function HomePage({
  searchParams,
}: HomePageProps) {
  await requireUser();
  const params = await searchParams;

  const page = Math.max(
    1,
    Math.min(
      100,
      Number.parseInt(params.page ?? "1", 10) || 1
    )
  );

  const sort =
    params.sort === "top" ? "top" : "newest";

  const category = params.category ?? "";

  const { posts, hasMore, categories: validCategories, selectedCategory } = await getFeedPosts(
    page,
    sort,
    category || undefined
  );

  function feedUrl(
    nextPage: number,
    nextSort = sort,
    nextCategory = selectedCategory
  ) {
    const urlParams = new URLSearchParams();

    if (nextPage > 1) {
      urlParams.set("page", String(nextPage));
    }

    if (nextSort !== "newest") {
      urlParams.set("sort", nextSort);
    }

    if (nextCategory) {
      urlParams.set("category", nextCategory);
    }

    const query = urlParams.toString();

    return query ? `/home?${query}` : "/home";
  }

  return (
    <AppShell>
<main className="flex w-full flex-1 flex-col gap-8 px-5 py-8 sm:px-8 lg:px-12">
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-xl font-semibold">
            Campus feed
          </h1>

          <div className="flex items-center gap-3">
            <Link
              href="/saved"
              className="rounded-lg border border-[var(--maroon)] px-4 py-2 text-sm font-medium text-[var(--maroon)] hover:bg-[var(--maroon-50)]"
            >
              Saved
            </Link>

            <Link
              href="/posts/new"
              className="rounded-lg bg-[var(--maroon)] px-4 py-2 text-sm font-medium text-white"
            >
              New post
            </Link>
          </div>
        </div>

        <FeedControls
          categories={validCategories}
          selectedCategory={selectedCategory}
          sort={sort}
        />
      </section>

      {posts.length === 0 ? (
        <div className="rounded-lg border border-[var(--border)] p-8 text-center">
          <p className="text-[var(--ink-soft)]">
            No posts found.
          </p>
        </div>
      ) : (
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {posts.map((post) => (
            <article
              key={post.id}
              className="flex flex-col rounded-xl border border-[var(--border)] p-5"
            >
              <div className="mb-3 flex items-center justify-between gap-3">
                <span className="rounded-full bg-[var(--maroon-100)] px-3 py-1 text-sm font-medium text-[var(--maroon)]">
                  {post.category}
                </span>

                <time className="text-sm text-[var(--ink-soft)]">
                  {new Date(
                    post.created_at
                  ).toLocaleDateString("en-US", { timeZone: "Asia/Beirut" })}
                </time>
              </div>

              <Link href={`/posts/${post.id}`}>
                <h3 className="mb-2 text-lg font-semibold hover:underline">
                  {post.title}
                </h3>
              </Link>

              <p className="line-clamp-3 whitespace-pre-wrap text-sm text-[var(--ink)]">
                {post.body}
              </p>

              <div className="mt-auto flex gap-4 pt-4 text-sm text-[var(--ink-soft)]">
                <span>
                  {post.upvote_count} upvotes
                </span>

                <span>
                  {post.comment_count} comments
                </span>
              </div>
            </article>
          ))}
        </section>
      )}

      <nav className="flex items-center justify-between gap-4">
        {page > 1 ? (
          <Link
            href={feedUrl(page - 1)}
            className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm"
          >
            Previous
          </Link>
        ) : (
          <span />
        )}

        <span className="text-sm text-[var(--ink-soft)]">
          Page {page}
        </span>

        {hasMore && page < 100 && (
          <Link
            href={feedUrl(page + 1)}
            className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm"
          >
            Load more
          </Link>
        )}
      </nav>

      <p className="text-sm text-[var(--ink-soft)]">
        Showing up to {POSTS_PER_PAGE} posts per page.
      </p>
    </main>
</AppShell>
  );
}
