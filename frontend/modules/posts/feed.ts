import "server-only";
import { z } from "zod";
import { requireUser } from "@/modules/auth";
import { createClient } from "@/lib/supabase/server";
import { log } from "@/modules/logging";

export const POSTS_PER_PAGE = 20;
export type FeedSort = "newest" | "top";
export type FeedPost = {
  id: string; author_id: string; title: string; body: string; category: string;
  created_at: string; edited_at: string | null; comment_count: number; upvote_count: number;
  /** The first image's thumbnail (sign it with signPostImages) and how many images there are. */
  cover_path: string | null; image_count: number;
};
export type FeedResult = {
  posts: FeedPost[]; hasMore: boolean; nextPage: number | null;
  categories: string[]; selectedCategory: string;
};
const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const feedSchema = z.object({
  categories: z.array(z.string()), selectedCategory: z.string(), hasMore: z.boolean(),
  posts: z.array(z.object({
    id: z.uuid(), author_id: z.uuid(), title: z.string(), body: z.string(), category: z.string(),
    created_at: z.string(), edited_at: z.string().nullable(), comment_count: count, upvote_count: count,
    cover_path: z.string().nullish().transform((path) => path ?? null),
    image_count: count.optional().default(0),
  })).max(POSTS_PER_PAGE),
});

/** One RLS-scoped request replaces category, ranked-post and comment-row reads. */
export async function getFeedPosts(page = 1, sort: FeedSort = "newest", category?: string): Promise<FeedResult> {
  await requireUser();
  const client = await createClient();
  const safePage = Number.isFinite(page) && page > 0 ? Math.min(100, Math.floor(page)) : 1;
  const { data, error } = await client.rpc("get_campus_feed_page", {
    p_page: safePage, p_sort: sort === "top" ? "top" : "newest",
    p_category: typeof category === "string" && category.length <= 200 ? category : "",
  });
  const result = feedSchema.safeParse(data);
  if (error || !result.success) {
    log.error("posts.feed.read_failure", { code: error?.code ?? "invalid_data" });
    throw new Error("Failed to load posts.");
  }
  return { ...result.data, nextPage: result.data.hasMore ? safePage + 1 : null };
}

/**
 * Which of these feed posts the signed-in student has upvoted: one small
 * indexed read (RLS-scoped), skipped when the page has no posts.
 */
export async function getMyUpvotedPostIds(postIds: string[]): Promise<Set<string>> {
  if (postIds.length === 0) return new Set();
  const user = await requireUser();
  const client = await createClient();
  const { data, error } = await client
    .from("post_upvotes")
    .select("post_id")
    .eq("user_id", user.id)
    .in("post_id", postIds);
  if (error) {
    // The feed still works; cards just show as not upvoted.
    log.error("posts.feed.upvote_state_failure", { code: error.code ?? "unknown" });
    return new Set();
  }
  return new Set(data.map((row) => row.post_id as string));
}

/** Which of these posts the signed-in student has saved ("pinned"); one small RLS-scoped read. */
export async function getMySavedPostIds(postIds: string[]): Promise<Set<string>> {
  if (postIds.length === 0) return new Set();
  const user = await requireUser();
  const client = await createClient();
  const { data, error } = await client
    .from("saved_posts")
    .select("post_id")
    .eq("user_id", user.id)
    .in("post_id", postIds);
  if (error) {
    log.error("posts.feed.saved_state_failure", { code: error.code ?? "unknown" });
    return new Set();
  }
  return new Set(data.map((row) => row.post_id as string));
}

const SAVED_FEED_LIMIT = 100;
type SavedFeedRow = {
  posts: {
    id: string; author_id: string; title: string; body: string; category: string;
    created_at: string; edited_at: string | null;
    post_upvotes?: { count: number }[]; post_comments?: { count: number }[];
    post_images?: { position: number; thumb_path: string }[] | null;
  } | null;
};

/**
 * The "Pinned" view: the student's saved posts with their counts, in one read
 * (the newest 100 saves), sorted and paged here.
 */
export async function getSavedFeedPosts(page = 1, sort: FeedSort = "newest"): Promise<FeedResult> {
  const user = await requireUser();
  const client = await createClient();
  const safePage = Number.isFinite(page) && page > 0 ? Math.min(100, Math.floor(page)) : 1;
  const [saved, categoryRows] = await Promise.all([
    client
      .from("saved_posts")
      .select("posts!inner(id, author_id, title, body, category, created_at, edited_at, post_upvotes(count), post_comments(count), post_images(position, thumb_path))")
      .eq("user_id", user.id)
      .eq("posts.status", "published")
      .order("created_at", { ascending: false })
      .limit(SAVED_FEED_LIMIT),
    client.from("categories").select("name").order("name"),
  ]);
  if (saved.error || categoryRows.error) {
    log.error("posts.feed.saved_read_failure", { code: (saved.error ?? categoryRows.error)?.code ?? "unknown" });
    throw new Error("Failed to load posts.");
  }
  const all: FeedPost[] = (saved.data as unknown as SavedFeedRow[]).flatMap((row) => {
    const post = row.posts;
    if (!post) return [];
    return [{
      id: post.id, author_id: post.author_id, title: post.title, body: post.body, category: post.category,
      created_at: post.created_at, edited_at: post.edited_at,
      upvote_count: post.post_upvotes?.[0]?.count ?? 0, comment_count: post.post_comments?.[0]?.count ?? 0,
      // The first image's thumbnail, like the feed's own rows.
      cover_path: [...(post.post_images ?? [])].sort((a, b) => a.position - b.position)[0]?.thumb_path ?? null,
      image_count: post.post_images?.length ?? 0,
    }];
  });
  all.sort((a, b) =>
    sort === "top"
      ? b.upvote_count - a.upvote_count || b.created_at.localeCompare(a.created_at)
      : b.created_at.localeCompare(a.created_at));
  const start = (safePage - 1) * POSTS_PER_PAGE;
  const posts = all.slice(start, start + POSTS_PER_PAGE);
  const hasMore = all.length > start + POSTS_PER_PAGE;
  return {
    posts, hasMore, nextPage: hasMore ? safePage + 1 : null,
    categories: categoryRows.data.map((row) => row.name as string), selectedCategory: "Pinned",
  };
}
