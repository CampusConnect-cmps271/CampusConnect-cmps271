
import type { Metadata } from "next";
import { AppShell } from "@/components/AppShell";
import Link from "next/link";
import { MessageCircle, Pin, Plus } from "lucide-react";
import { requireUser } from "@/modules/auth";
import {
  getFeedPosts,
  getMyUpvotedPostIds,
  POSTS_PER_PAGE,
} from "@/modules/posts/feed";
import { CardUpvote } from "@/modules/posts/CardUpvote";
import { FeedFilters } from "@/modules/posts/FeedFilters";
import { PostSearchForm } from "@/modules/posts/PostSearchForm";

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

  const upvotedIds = await getMyUpvotedPostIds(posts.map((post) => post.id));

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
      <section className="space-y-4 pb-6">
        <div className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-3 md:grid-cols-[1fr_minmax(0,36rem)_1fr]">
          <h2 className="text-xl font-semibold">
            Campus Feed
          </h2>

          <div className="col-span-2 row-start-2 min-w-0 md:col-span-1 md:col-start-2 md:row-start-1">
            <PostSearchForm compact />
          </div>

          <div className="flex items-center gap-3 justify-self-end md:col-start-3 md:row-start-1">
            <FeedFilters
              categories={validCategories}
              selectedCategory={selectedCategory}
              sort={sort}
            />

            <Link
              href="/saved"
              aria-label="Saved posts"
              title="Saved posts"
              className="inline-flex items-center justify-center rounded-lg border border-[var(--border)] px-3 py-2"
            >
              <Pin size={18} aria-hidden="true" />
            </Link>

            <Link
              href="/posts/new"
              aria-label="New post"
              title="New post"
              className="inline-flex items-center justify-center rounded-lg bg-[var(--maroon)] px-3 py-2 text-white"
            >
              <Plus size={18} aria-hidden="true" />
            </Link>
          </div>
        </div>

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
              className="flex flex-col rounded-xl border border-[var(--border)] bg-white/50! p-5 shadow-[var(--shadow-sm)]!"
            >
              <div className="mb-3 flex items-center justify-between gap-3">
                <span className="rounded-full bg-[var(--maroon-100)] px-3 py-1 text-xs font-medium text-[var(--maroon)]">
                  {post.category}
                </span>

                <time className="text-xs text-[var(--ink-soft)]">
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

              <p className="line-clamp-3 whitespace-pre-wrap text-sm opacity-80">
                {post.body}
              </p>

              <div className="mt-auto flex items-center gap-3 pt-4 text-xs text-[var(--ink-soft)]">
                <CardUpvote
                  postId={post.id}
                  initialCount={post.upvote_count}
                  initiallyUpvoted={upvotedIds.has(post.id)}
                />

                <Link
                  href={`/posts/${post.id}#comments-heading`}
                  aria-label={`Comment, ${post.comment_count} comments`}
                  title="Comment"
                  className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 hover:bg-[var(--maroon-100)]"
                >
                  <MessageCircle size={16} aria-hidden="true" />
                  {post.comment_count}
                </Link>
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

        <span className="text-sm opacity-70">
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

      <p className="text-xs opacity-60">
        Showing up to {POSTS_PER_PAGE} posts per page.
      </p>
    </main>
</AppShell>
  );
}
