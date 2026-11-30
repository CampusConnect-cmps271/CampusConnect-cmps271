import type { Metadata } from "next";
import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import { requireUser } from "@/modules/auth";
import {
  getFeedPosts,
  getMySavedPostIds,
  getMyUpvotedPostIds,
  getSavedFeedPosts,
  type FeedSort,
} from "@/modules/posts";
import { signPostImages } from "@/modules/posts";
import { MessageButton } from "@/modules/messaging";
import { getDisplayNames } from "@/modules/profiles";
import { PinButton, VoteButton } from "@/modules/posts";
import { CATEGORY_TONES, FALLBACK_TONE } from "@/modules/posts";
import styles from "@/modules/posts/home-feed.module.css";

export const metadata: Metadata = { title: "Home · CampusConnect" };

type HomePageProps = {
  searchParams: Promise<{ page?: string; sort?: string; category?: string }>;
};

const PINNED = "Pinned";
const TIMEZONE = "Asia/Beirut";

const LEAD = { card: "#6B1830", tagInk: "#6B1830" };

const dayKey = (date: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE }).format(date);

function whenLabel(iso: string) {
  const created = new Date(iso);
  const now = new Date();
  if (dayKey(created) === dayKey(now)) return "Today";
  if (dayKey(created) === dayKey(new Date(now.getTime() - 86_400_000))) return "Yesterday";
  return created.toLocaleDateString("en-US", {
    timeZone: TIMEZONE,
    month: "short",
    day: "numeric",
    ...(dayKey(created).slice(0, 4) === dayKey(now).slice(0, 4) ? {} : { year: "numeric" }),
  });
}

const ICON = {
  width: 20,
  height: 20,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

export default async function HomePage({ searchParams }: HomePageProps) {
  await requireUser();
  const params = await searchParams;

  const page = Math.max(1, Math.min(100, Number.parseInt(params.page ?? "1", 10) || 1));
  const sort: FeedSort = params.sort === "top" ? "top" : "newest";
  const pinnedView = params.category === PINNED;

  const { posts, hasMore, categories, selectedCategory } = pinnedView
    ? await getSavedFeedPosts(page, sort)
    : await getFeedPosts(page, sort, params.category || undefined);

  const ids = posts.map((post) => post.id);
  // The posts' first thumbnails are signed in the same round as the vote and save marks.
  const [upvotedIds, savedIds, coverLinks, authorNames] = await Promise.all([
    getMyUpvotedPostIds(ids),
    pinnedView ? Promise.resolve(new Set(ids)) : getMySavedPostIds(ids),
    signPostImages(posts.map((post) => post.cover_path)),
    // Who wrote each post, for its Message button.
    getDisplayNames(posts.map((post) => post.author_id)),
  ]);

  function url(next: { page?: number; sort?: FeedSort; category?: string }) {
    const query = new URLSearchParams();
    const nextSort = next.sort ?? sort;
    const nextCategory = next.category ?? selectedCategory;
    if (next.page && next.page > 1) query.set("page", String(next.page));
    if (nextSort !== "newest") query.set("sort", nextSort);
    if (nextCategory) query.set("category", nextCategory);
    const text = query.toString();
    return text ? `/home?${text}` : "/home";
  }

  const chips = [
    { label: "All", value: "" },
    ...categories.map((name) => ({ label: name, value: name })),
    { label: PINNED, value: PINNED },
  ];

  return (
    <div className={styles.root} data-home-feed>
      <div className={styles.container}>
        <div className={styles.hero}>
          <h1 className={styles.headline}>
            What&apos;s happening <span className={styles.accent}>on campus?</span>
          </h1>

          <form action="/search" method="get" role="search" className={styles.search}>
            <button type="submit" aria-label="Search posts" title="Search posts" className={styles.searchGo}>
              <svg {...ICON}>
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
            </button>
            <input
              type="search"
              name="q"
              aria-label="Search posts by keyword"
              maxLength={200}
              placeholder="e.g. library hours or المكتبة"
              dir="auto"
            />
          </form>

          <nav aria-label="Filter posts" className={styles.chips}>
            {chips.map((chip) => {
              const on = chip.value === selectedCategory;
              return (
                <Link
                  key={chip.label}
                  href={url({ category: chip.value })}
                  aria-current={on ? "true" : undefined}
                  className={`${styles.chip} ${styles.btn} ${on ? styles.chipOn : ""}`}
                >
                  {chip.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <main id="main-content" className={styles.main}>
          <div className={styles.feedHead}>
            <h2 className={styles.feedTitle}>Campus Feed</h2>
            <div role="group" aria-label="Sort posts" className={styles.sort}>
              {(["newest", "top"] as const).map((value) => {
                const on = sort === value;
                return (
                  <Link
                    key={value}
                    href={url({ sort: value })}
                    aria-current={on ? "true" : undefined}
                    className={`${styles.sortItem} ${styles.btn} ${on ? styles.sortOn : ""}`}
                  >
                    {value === "top" ? "Top" : "New"}
                  </Link>
                );
              })}
            </div>
          </div>

          <div className={styles.cards}>
            {posts.map((post, index) => {
              const lead = index === 0;
              const wide = index % 4 === 0 || index % 4 === 3;
              const tone = lead ? LEAD : (CATEGORY_TONES[post.category] ?? FALLBACK_TONE);
              const article: CSSProperties = {
                flex: wide ? "3 1 440px" : "2 1 300px",
                background: tone.card,
                color: lead ? "#FFFFFF" : "#2B1720",
              };
              return (
                <article key={post.id} className={styles.post} style={article}>
                  <div className={styles.postTop}>
                    <div className={styles.meta}>
                      <div className={styles.tags}>
                        <span className={styles.tag} style={{ color: tone.tagInk }}>{post.category}</span>
                        <span>{whenLabel(post.created_at)}</span>
                      </div>
                      <PinButton
                        postId={post.id}
                        title={post.title}
                        pinned={savedIds.has(post.id)}
                        refreshOnChange={pinnedView}
                      />
                    </div>
                    <h3 dir="auto" className={styles.title} style={{ fontSize: lead ? "30px" : "23px" }}>
                      <Link prefetch={false} href={`/posts/${post.id}`}>{post.title}</Link>
                    </h3>
                    <p dir="auto" className={styles.body}>{post.body}</p>
                    {post.cover_path && coverLinks.has(post.cover_path) ? (
                      // The title is the link for keyboards and screen readers; the picture is a shortcut for pointers.
                      <Link prefetch={false} href={`/posts/${post.id}`} tabIndex={-1} aria-hidden="true" className={styles.cover}>
                        <Image src={coverLinks.get(post.cover_path)!} alt="" fill unoptimized sizes="(min-width: 80rem) 24rem, (min-width: 48rem) 50vw, 100vw" style={{ objectFit: "cover" }} />
                        {post.image_count > 1 ? <span className={styles.coverCount}>+{post.image_count - 1}</span> : null}
                      </Link>
                    ) : null}
                  </div>
                  <div className={styles.actions}>
                    <VoteButton
                      postId={post.id}
                      title={post.title}
                      count={post.upvote_count}
                      voted={upvotedIds.has(post.id)}
                      lead={lead}
                    />
                    <Link
                      href={`/posts/${post.id}#comments-heading`}
                      aria-label={`Reply to ${post.title}, ${post.comment_count} comments`}
                      className={`${styles.reply} ${styles.btn}`}
                    >
                      <svg {...ICON} width={18} height={18}>
                        <path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3 21l2.1-5.7A8.4 8.4 0 1 1 21 11.5z" />
                      </svg>
                      <span>{post.comment_count}</span>
                    </Link>
                    <MessageButton studentId={post.author_id} studentName={authorNames[post.author_id] ?? "CampusConnect student"} compact />
                  </div>
                </article>
              );
            })}
          </div>

          {posts.length === 0 && (
            <div className={styles.empty}>
              {pinnedView
                ? "Nothing pinned yet. Tap the pin on any post to keep it here."
                : "No posts match. Try another word or category."}
            </div>
          )}

          {(page > 1 || (hasMore && page < 100)) && (
            <nav aria-label="Pages" className={styles.paging}>
              {page > 1 && (
                <Link href={url({ page: page - 1 })} className={`${styles.chip} ${styles.btn}`}>
                  Previous
                </Link>
              )}
              {hasMore && page < 100 && (
                <Link href={url({ page: page + 1 })} className={`${styles.chip} ${styles.btn}`}>
                  Load more
                </Link>
              )}
            </nav>
          )}
        </main>
      </div>
    </div>
  );
}
