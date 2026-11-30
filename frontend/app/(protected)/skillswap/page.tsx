import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Plus } from "lucide-react";
import { requireUser } from "@/modules/auth";
import { BackLink } from "@/modules/navigation/components/BackLink";
import {
  BoardSearchForm,
  boardHref,
  listSkillSwapPosts,
  parseBoardSearch,
  SkillSwapCardView,
} from "@/modules/skillswap";
import styles from "@/modules/skillswap/skillswap.module.css";

export const metadata: Metadata = {
  title: "SkillSwap · CampusConnect",
};

type SkillSwapBoardProps = {
  searchParams: Promise<{ q?: string | string[]; in?: string | string[]; page?: string | string[] }>;
};

export default async function SkillSwapBoardPage({ searchParams }: SkillSwapBoardProps) {
  await requireUser();
  const search = parseBoardSearch(await searchParams);
  const { cards, hasMore } = await listSkillSwapPosts(search);
  const searching = search.q !== "";

  return (
    <div className={styles.root} data-warm-page data-wide-page data-back-bubble>
      <main className={styles.page}>
        <BackLink href="/home" aria-label="Back to home" title="Back to home" className={styles.backBubble}>
          <ArrowLeft size={20} strokeWidth={1.8} aria-hidden="true" />
        </BackLink>

        <div className={styles.intro}>
          <h1 className={styles.heading}>SkillSwap</h1>
          <p className={styles.lead}>Find a student who can teach what you want to learn, and offer something back.</p>
        </div>

        <BoardSearchForm q={search.q} field={search.field} />

        {searching ? (
          <p className={styles.status} role="status">
            {cards.length === 0 ? "No" : hasMore ? `More than ${cards.length}` : cards.length} skill swap
            {cards.length === 1 && !hasMore ? "" : "s"} where someone {search.field === "learn" ? "wants to learn" : "can teach"} “{search.q}”.{" "}
            <Link href="/skillswap">Clear search</Link>
          </p>
        ) : null}

        <ul aria-label="Skill swaps" className={styles.grid}>
          <li>
            <Link href="/skillswap/new" className={styles.tile}>
              <span aria-hidden="true" className={styles.tilePlus}>
                <Plus size={24} strokeWidth={1.8} />
              </span>
              <strong>Offer a skill swap</strong>
              <span className={styles.tileText}>Share what you can teach</span>
            </Link>
          </li>
          {cards.map((card) => (
            <li key={card.postId}>
              <SkillSwapCardView card={card} />
            </li>
          ))}
        </ul>

        {cards.length === 0 ? (
          <p role="status" className={styles.empty}>
            {searching ? "No matching swaps. Try another skill, or offer your own." : "No skill swaps yet. Post the first one."}
          </p>
        ) : null}

        {hasMore ? (
          <Link
            href={boardHref({ ...search, page: search.page + 1 })}
            scroll={false}
            className={`${styles.pill} ${styles.soft} ${styles.more} ${styles.btn}`}
          >
            Load more
          </Link>
        ) : null}
      </main>
    </div>
  );
}
