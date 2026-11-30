import Link from "next/link";
import { requireUser } from "@/modules/auth";
import { createClient } from "@/lib/supabase/server";
import PostForm from "./post-form";
import { readQuestionTitle, type PostSearchParams } from "@/modules/posts/search-navigation";
import styles from "./new-post.module.css";

export default async function NewPostPage({ searchParams }: { searchParams: Promise<PostSearchParams> }) {
  await requireUser();
  const initialTitle = readQuestionTitle(await searchParams);

  const supabase = await createClient();

  const { data: categories, error } = await supabase
    .from("categories")
    .select("id, name")
    .order("id", { ascending: true });

  if (error) {
    throw new Error("Failed to load categories.");
  }

  return (
    <div className={styles.root} data-warm-page data-narrow-page data-hide-new-post>
      <main className={styles.page}>
        <Link href="/home" className={styles.back}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M11 6l-6 6 6 6" />
          </svg>
          Back to home
        </Link>

        <div className={styles.intro}>
          <h1 className={styles.heading}>Create a post</h1>
          <p className={styles.lead}>
            Share a question, announcement, or update with your campus community.
          </p>
        </div>

        <div className={styles.wrap}>
          {/* SkillSwap posts are written through their own template. */}
          <PostForm
            key={initialTitle}
            categories={(categories ?? []).filter((category) => category.name !== "SkillSwap")}
            initialTitle={initialTitle}
          />

          <Link href="/skillswap/new" className={styles.swap}>
            <span className={styles.swapText}>Want to trade skills?</span>
            <strong>Offer a skill swap</strong>
          </Link>
        </div>
      </main>
    </div>
  );
}
