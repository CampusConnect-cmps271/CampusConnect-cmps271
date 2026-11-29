import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/modules/auth";
import {
  AnnounceResults,
  boardHref,
  listSkillSwapPosts,
  parseBoardSearch,
  resultCountText,
  SkillSwapCardView,
  SkillSwapNotice,
} from "@/modules/skillswap";

export const metadata: Metadata = {
  title: "SkillSwap · CampusConnect",
};

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)]";
const TEXT_LINK = `inline-flex min-h-11 items-center rounded-md text-sm font-semibold text-[var(--maroon)] hover:underline ${FOCUS}`;
const BUTTON_LINK = `inline-flex min-h-11 items-center justify-center rounded-lg border border-[var(--border)] bg-white px-4 py-2 text-sm font-semibold text-[var(--maroon)] hover:border-[var(--maroon-200)] hover:bg-[var(--maroon-50)] ${FOCUS}`;
const EMPTY = "flex flex-col items-center gap-3 rounded-xl border border-[var(--border)] bg-white p-6 text-center text-[var(--ink)] shadow-[var(--shadow-sm)] sm:p-8";

/** The board's results, under the layout's heading and search. */
export default async function SkillSwapBoardPage({ searchParams }: PageProps<"/skillswap">) {
  const user = await requireUser();
  const search = parseBoardSearch(await searchParams);
  const { cards, hasMore } = await listSkillSwapPosts(search);
  const searching = search.q !== "";
  const count = resultCountText(cards.length, hasMore, search);
  // No one offers it: ask for it. No one asks for it: offer it.
  const ask =
    search.field === "teach"
      ? { href: `/skillswap/new?learn=${encodeURIComponent(search.q)}`, label: `Post that you want to learn “${search.q}”` }
      : { href: `/skillswap/new?teach=${encodeURIComponent(search.q)}`, label: `Offer to teach “${search.q}”` };

  return (
    <>
      <SkillSwapNotice />
      {/* The layout's live region says the count; this copy is for sight. */}
      <AnnounceResults text={count} />

      {searching && cards.length > 0 ? (
        <p className="flex flex-wrap items-center gap-x-3 text-sm text-[var(--ink-soft)]">
          <span aria-hidden="true">{count}</span>
          <Link href="/skillswap" className={TEXT_LINK}>
            Clear search
          </Link>
        </p>
      ) : null}

      {cards.length === 0 ? (
        searching ? (
          <section aria-labelledby="skillswap-empty" className={EMPTY}>
            <h2 id="skillswap-empty" className="text-lg font-semibold [overflow-wrap:anywhere]">
              No matches for “{search.q}”
            </h2>
            <p className="text-sm text-[var(--ink-soft)]">Try another word, or post what you&apos;re looking for.</p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link href="/skillswap" className={BUTTON_LINK}>
                Clear search
              </Link>
              <Link href={ask.href} className={`${BUTTON_LINK} [overflow-wrap:anywhere]`}>
                {ask.label}
              </Link>
            </div>
          </section>
        ) : (
          <section aria-labelledby="skillswap-empty" className={EMPTY}>
            <h2 id="skillswap-empty" className="text-lg font-semibold">
              No skill swaps yet
            </h2>
            <p className="text-sm text-[var(--ink-soft)]">
              Be the first: say what you can teach and what you&apos;d like to learn.
            </p>
            <Link href="/skillswap/new" className={BUTTON_LINK}>
              Post the first one
            </Link>
          </section>
        )
      ) : (
        <ul aria-label="Skill swaps" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {cards.map((card) => (
            <li key={card.postId}>
              <SkillSwapCardView card={card} search={search} mine={card.author.id === user.id} />
            </li>
          ))}
        </ul>
      )}

      {hasMore ? (
        <Link href={boardHref({ ...search, page: search.page + 1 })} scroll={false} className={`self-center ${BUTTON_LINK}`}>
          Load more
        </Link>
      ) : null}
    </>
  );
}
