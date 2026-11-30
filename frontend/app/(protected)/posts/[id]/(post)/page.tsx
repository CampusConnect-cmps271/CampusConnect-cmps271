import { BackLink } from "@/modules/navigation/client";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/modules/auth";
import { PostedIn } from "@/modules/communities";
import { MessageButton } from "@/modules/messaging";
import { getMyProfile, getProfile } from "@/modules/profiles";
import { getSkillSwapDetails, meetingMethodLabel } from "@/modules/skillswap";
import { createClient } from "@/lib/supabase/server";
import { PostImages, signPostImages } from "@/modules/posts";
import { PosterFacts, SkillSwapNotice } from "@/modules/skillswap";
import PostCard from "../PostCard";
import SwapPostCard from "../SwapPostCard";
import CommentSection, { loadComments } from "../comment-section";
import { isGone, readPost } from "../read-post";
import { ReportDialog } from "@/modules/moderation";
import styles from "../post-page.module.css";

type PostPageProps = {
  params: Promise<{
    id: string;
  }>;
};

export const metadata: Metadata = {
  title: "Post · CampusConnect",
};

const TIMEZONE = "Asia/Beirut";

/** "Nov 30, 12:17 AM", with the year when it is not this year. */
function postedAt(iso: string) {
  const date = new Date(iso);
  const year = (value: Date) => new Intl.DateTimeFormat("en-US", { timeZone: TIMEZONE, year: "numeric" }).format(value);
  return date.toLocaleString("en-US", {
    timeZone: TIMEZONE,
    month: "short",
    day: "numeric",
    ...(year(date) === year(new Date()) ? {} : { year: "numeric" }),
    hour: "numeric",
    minute: "2-digit",
  });
}

function BackToHome({ href = "/home", label = "Back to home" }: { href?: string; label?: string }) {
  return (
    <BackLink href={href} aria-label={label} title={label} className={styles.backBubble}>
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M19 12H5M11 6l-6 6 6 6" />
      </svg>
    </BackLink>
  );
}

export default async function PostPage({
  params,
}: PostPageProps) {
  const user = await requireUser();
  const { id } = await params;

  const supabase = await createClient();

  // layout.tsx has already answered 404 for a missing or deleted post; this
  // reads the same cached row, with its images.
  const { post, error } = await readPost(id);

  if (error || !post || isGone(post)) {
    notFound();
  }

  const isAuthor = post.author_id === user.id;

  if (post.status === "removed") {
    return (
      <div className={styles.root} data-warm-page data-compact-page data-back-bubble>
        <main id="main-content" className={styles.page}>
          <BackToHome />
          <article className={styles.card}>
            <h1 className={styles.title}>Removed by a moderator</h1>
            <p className={styles.text}>
              This post violated the CampusConnect community guidelines and is no longer available.
            </p>
          </article>
        </main>
      </div>
    );
  }

  // Everything the page needs is read at once. The categories and the pinned
  // post are only read for the author, who is the only one who can edit or pin.
  const editable = isAuthor && post.category !== "SkillSwap";
  // One image shows whole; several show as thumbnails that open the image.
  const images = (post.post_images ?? []) as { path: string; thumb_path: string }[];
  const [author, countResult, myUpvoteResult, mySaveResult, comments, myProfile, categoriesResult, swap, imageLinks] =
    await Promise.all([
      isAuthor ? null : getProfile(post.author_id),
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
      isAuthor ? getMyProfile() : null,
      editable
        ? supabase.from("categories").select("id, name").order("id", { ascending: true })
        : null,
      // A SkillSwap post's details are read with everything else, not after it.
      post.category === "SkillSwap" ? getSkillSwapDetails(post.id) : null,
      signPostImages(images.flatMap((image) => (images.length === 1 ? [image.path] : [image.path, image.thumb_path]))),
    ]);

  const gallery = images.flatMap((image) => {
    const url = imageLinks.get(image.path);
    const thumbUrl = images.length === 1 ? url : imageLinks.get(image.thumb_path);
    return url && thumbUrl ? [{ url, thumbUrl }] : [];
  });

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

  if (categoriesResult?.error) {
    throw new Error("Failed to load categories.");
  }

  const authorName = isAuthor ? "You" : (author?.fullName ?? "CampusConnect student");
  const categories = (categoriesResult?.data ?? [])
    .map((category) => category.name as string)
    .filter((name) => name !== "SkillSwap");

  if (swap) {
    return (
      <div className={styles.root} data-warm-page data-compact-page data-back-bubble>
        <main id="main-content" className={styles.page}>
          <BackToHome href="/skillswap" label="Back to SkillSwap board" />

          {/* "Skill swap posted." after the student's own create or edit, then out of the URL. */}
          <SkillSwapNotice />

          <SwapPostCard
            postId={post.id}
            when={postedAt(post.created_at)}
            editedWhen={
              post.edited_at
                ? new Date(post.edited_at).toLocaleString("en-US", { timeZone: TIMEZONE })
                : null
            }
            author={{
              name: authorName,
              initial: authorName.trim().charAt(0).toUpperCase() || "C",
              href: author ? `/profile/${author.id}` : null,
            }}
            isOwner={isAuthor}
            upvotes={upvoteCount ?? 0}
            upvoted={Boolean(myUpvote)}
            saved={Boolean(mySave)}
            pinned={myProfile?.pinnedPostId === post.id}
            swap={{
              canTeach: swap.canTeach,
              wantsToLearn: swap.wantsToLearn,
              meeting: meetingMethodLabel(swap.meetingMethod),
              availability: swap.availability,
              details: swap.details,
            }}
            facts={author ? <PosterFacts profile={author} /> : null}
            message={
              author ? (
                <MessageButton studentId={author.id} studentName={author.fullName} />
              ) : null
            }
            report={!isAuthor ? <ReportDialog targetType="post" targetId={post.id} /> : null}
          />

          <CommentSection postId={post.id} userId={user.id} comments={comments} showCount />
        </main>
      </div>
    );
  }

  return (
    <div className={styles.root} data-warm-page data-compact-page data-back-bubble>
      <main id="main-content" className={styles.page}>
        <BackToHome />

        <PostCard
          post={{ id: post.id, title: post.title, body: post.body, category: post.category, editedAt: post.edited_at ?? null }}
          when={postedAt(post.created_at)}
          editedWhen={
            post.edited_at
              ? new Date(post.edited_at).toLocaleString("en-US", { timeZone: TIMEZONE })
              : null
          }
          author={{
            name: authorName,
            initial: authorName.trim().charAt(0).toUpperCase() || "C",
            href: author ? `/profile/${author.id}` : null,
          }}
          isOwner={isAuthor}
          upvotes={upvoteCount ?? 0}
          upvoted={Boolean(myUpvote)}
          saved={Boolean(mySave)}
          commentCount={comments.length}
          pinned={myProfile?.pinnedPostId === post.id}
          categories={categories}
          details={null}
          media={gallery.length > 0 ? <PostImages images={gallery} /> : null}
          postedIn={<PostedIn postId={post.id} />}
          extras={
            author ? <MessageButton studentId={author.id} studentName={author.fullName} /> : null
          }
          report={!isAuthor ? <ReportDialog targetType="post" targetId={post.id} /> : null}
        />

        <CommentSection postId={post.id} userId={user.id} comments={comments} showCount />
      </main>
    </div>
  );
}
