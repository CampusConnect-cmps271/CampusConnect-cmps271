
import type { Metadata } from "next";
import { AppShell } from "@/components/AppShell";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/modules/auth";
import { PostedIn } from "@/modules/communities";
import { MessageButton } from "@/modules/messaging";
import { getProfile, PinPostButton } from "@/modules/profiles";
import { signPostImages } from "@/modules/posts";
import { PosterFacts, SkillSwapDetails } from "@/modules/skillswap";
import { createClient } from "@/lib/supabase/server";
import DeletePostButton from "../delete-post-button";
import UpvoteButton from "../upvote-button";
import SaveButton from "../save-button";
import CommentSection, { loadComments } from "../comment-section";
import { isGone, readPost } from "../read-post";
import { ReportDialog } from "@/modules/moderation";

type PostPageProps = {
  params: Promise<{
    id: string;
  }>;
};

export const metadata: Metadata = {
  title: "Post · CampusConnect",
};

export default async function PostPage({
  params,
}: PostPageProps) {
  const user = await requireUser();
  const { id } = await params;

  const supabase = await createClient();

  // layout.tsx has already answered 404 for a missing or deleted post; this
  // reads the same cached row.
  const { post, error } = await readPost(id);

  if (error || !post || isGone(post)) {
    notFound();
  }

  const isAuthor = post.author_id === user.id;
  const author = isAuthor ? null : await getProfile(post.author_id);

  if (post.status === "removed") {
    return (
      <main id="main-content" className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6">
        <Link href="/home" className="mb-8 inline-block text-sm text-[var(--maroon)] hover:underline">
          ← Back to feed
        </Link>
        <article className="rounded-xl border border-[var(--danger-100)] p-6">
          <h1 className="text-2xl font-bold">Removed by a moderator</h1>
          <p className="mt-3 text-sm opacity-75">
            This post violated the CampusConnect community guidelines and is no longer available.
          </p>
        </article>
      </main>
    );
  }

  const [countResult, myUpvoteResult, mySaveResult, comments, imageLinks] =
    await Promise.all([
      supabase
        .from("post_upvotes")
        .select("*", { count: "exact", head: true })
        .eq("post_id", post.id),
      supabase
        .from("post_upvotes")
        .select("post_id")
        .eq("post_id", post.id)
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("saved_posts")
        .select("post_id")
        .eq("post_id", post.id)
        .eq("user_id", user.id)
        .maybeSingle(),
      loadComments(post.id),
      signPostImages(supabase, [post.image_path]),
    ]);
  const imageUrl = post.image_path ? imageLinks.get(post.image_path) : undefined;

  const { count: upvoteCount, error: countError } = countResult;
  const { data: myUpvote, error: myUpvoteError } = myUpvoteResult;
  const { data: mySave, error: mySaveError } = mySaveResult;

  if (countError) {
    console.error("Failed to load upvote count:", countError);
    throw new Error("Failed to load upvotes.");
  }

  if (myUpvoteError) {
    console.error("Failed to load upvote status:", myUpvoteError);
    throw new Error("Failed to load upvote status.");
  }

  if (mySaveError) {
    console.error("Failed to load saved status:", mySaveError);
    throw new Error("Failed to load saved status.");
  }

  return (
    <AppShell>
<main id="main-content" className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6">
      <Link
        href="/home"
        className="mb-8 inline-block text-sm text-[var(--maroon)] hover:underline"
      >
        ← Back to home
      </Link>

      <article className="rounded-xl border border-[var(--border)] p-6">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <span className="rounded-full bg-[var(--maroon-100)] px-3 py-1 text-xs font-medium text-[var(--maroon)]">
            {post.category}
          </span>

          <time dateTime={post.created_at} className="text-xs text-[var(--ink-soft)]">
            Posted{" "}
            {new Date(post.created_at).toLocaleString("en-US", { timeZone: "Asia/Beirut" })}
          </time>
        </div>

        <h1 className="mb-4 text-3xl font-bold [overflow-wrap:anywhere]">
          {post.title}
        </h1>

        <div className="mb-6 flex flex-wrap items-center gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <p className="text-sm text-[var(--ink-soft)]">
              Author:{" "}
              {isAuthor ? (
                "You"
              ) : author ? (
                <Link
                  href={`/profile/${author.id}`}
                  className="font-medium text-[var(--maroon)] underline-offset-2 hover:underline"
                >
                  {author.fullName}
                </Link>
              ) : (
                "CampusConnect student"
              )}
              <PostedIn postId={post.id} />
            </p>
            {/* SCRUM-305: a SkillSwap poster's public profile in brief. */}
            {post.category === "SkillSwap" && author ? <PosterFacts profile={author} /> : null}
          </div>

          {author ? (
            <MessageButton studentId={author.id} studentName={author.fullName} />
          ) : null}
        </div>

        {post.category === "SkillSwap" ? (
          <SkillSwapDetails postId={post.id} body={post.body} />
        ) : (
          <div className="whitespace-pre-wrap break-words leading-7">
            {post.body}
          </div>
        )}

        {imageUrl ? (
          <div className="relative mt-6 aspect-[4/3] w-full overflow-hidden rounded-lg border border-[var(--border)] bg-black/5">
            {/* A signed Storage link that expires; served as-is, not through the optimizer. */}
            <Image
              src={imageUrl}
              alt={post.image_alt ?? "Image shared with this post"}
              fill
              unoptimized
              loading="eager"
              sizes="(min-width: 42rem) 42rem, 100vw"
              className="object-contain"
            />
          </div>
        ) : null}

        {post.edited_at && (
          <p className="mt-6 text-xs text-[var(--ink-soft)]">
            Last edited{" "}
            {new Date(post.edited_at).toLocaleString("en-US", { timeZone: "Asia/Beirut" })}
          </p>
        )}

        <div className="mt-8 flex flex-wrap items-center gap-4 border-t border-[var(--border)] pt-5">
          <UpvoteButton
            postId={post.id}
            initialCount={upvoteCount ?? 0}
            initiallyUpvoted={Boolean(myUpvote)}
          />

          <SaveButton
            postId={post.id}
            initiallySaved={Boolean(mySave)}
          />

          <span className="text-sm text-[var(--ink-soft)]">
            {comments.length}{" "}
            {comments.length === 1 ? "comment" : "comments"}
          </span>

          {!isAuthor ? <ReportDialog targetType="post" targetId={post.id} /> : null}
        </div>

        {isAuthor && (
          <div className="mt-6 flex flex-wrap gap-3 border-t border-[var(--border)] pt-5">
            <Link
              href={post.category === "SkillSwap" ? `/skillswap/${post.id}/edit` : `/posts/${post.id}/edit`}
              className="inline-flex min-h-11 items-center rounded-lg bg-[var(--maroon)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--maroon-dark)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)]"
            >
              Edit post
            </Link>

            <DeletePostButton
              postId={post.id}
              afterDelete={post.category === "SkillSwap" ? "/skillswap?notice=deleted" : undefined}
            />

            <PinPostButton postId={post.id} />
          </div>
        )}

        <CommentSection
          postId={post.id}
          userId={user.id}
          comments={comments}
        />
      </article>
    </main>
</AppShell>
  );
}
