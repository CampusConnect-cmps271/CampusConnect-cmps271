import { AppShell } from "@/components/AppShell";
import type { Metadata } from "next";
import { requireUser } from "@/modules/auth";
import { parsePostSearch, type PostSearchParams } from "@/modules/posts";
import { PostSearchForm } from "@/modules/posts";
import { PostSearchResults } from "@/modules/posts";
import styles from "@/modules/posts/post-search.module.css";

export const metadata: Metadata = { title: "Search posts · CampusConnect" };

export default async function PostSearchPage({ searchParams }: { searchParams: Promise<PostSearchParams> }) {
  await requireUser();
  const { query, page } = parsePostSearch(await searchParams);
  return <AppShell>
<main id="main-content" className={styles.page}>
    <h1 className="sr-only">Search campus posts</h1>
    <PostSearchForm key={query} query={query} showClear backHref="/home" />
    <PostSearchResults query={query} page={page} />
  </main>
</AppShell>;
}
