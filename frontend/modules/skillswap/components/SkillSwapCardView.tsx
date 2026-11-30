import Link from "next/link";
import { MessageButton } from "@/modules/messaging";
import { formatPostDate } from "@/modules/profiles";
import { matchReason, skillSwapText } from "../format";
import { meetingMethodLabel } from "../schema";
import type { BoardSearch } from "../search";
import type { SkillSwapCard } from "../types";
import { PosterFacts } from "./PosterFacts";
import { SkillSwapText } from "./SkillSwapText";
import { AVATAR, CARD, FOCUS, TEXT_LINK } from "./styles";

type SkillSwapCardViewProps = {
  card: SkillSwapCard;
  /** The board's search, so the card can mark what matched. */
  search: Pick<BoardSearch, "q" | "field">;
  /** The signed-in student's own post: Edit instead of Message. */
  mine: boolean;
};

/**
 * One SkillSwap post on the board: who posted it (their public profile in
 * brief), why it fits in plain words ("Offers … · Wants …") with the search
 * marked, and how they'd like to meet. Message reaches them from here.
 */
export function SkillSwapCardView({ card, search, mine }: SkillSwapCardViewProps) {
  const { author } = card;
  const initial = author.fullName.trim().charAt(0).toUpperCase() || "?";

  return (
    <article className={`flex h-full flex-col gap-3 p-4 ${CARD}`}>
      <header className="flex items-start gap-3">
        <span aria-hidden="true" className={AVATAR}>
          {initial}
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex flex-wrap items-center justify-between gap-x-2">
            <Link
              href={`/profile/${author.id}`}
              className={`inline-flex min-h-11 min-w-0 items-center rounded-md font-semibold text-[var(--maroon)] [overflow-wrap:anywhere] hover:underline ${FOCUS}`}
            >
              {mine ? `${author.fullName} (you)` : author.fullName}
            </Link>
            <time dateTime={card.createdAt} className="text-xs text-[var(--ink-soft)]">
              {formatPostDate(card.createdAt)}
            </time>
          </div>
          <PosterFacts profile={author} />
        </div>
      </header>

      <dl className="flex flex-col gap-2 text-sm">
        {matchReason(card, search).map((line) => (
          <div key={line.field} className="grid grid-cols-[4rem_minmax(0,1fr)] gap-2">
            <dt className="font-semibold text-[var(--ink-soft)]">{line.label}</dt>
            <dd className="line-clamp-3 whitespace-pre-wrap [overflow-wrap:anywhere]">
              <SkillSwapText parts={line.parts} />
            </dd>
          </div>
        ))}
      </dl>

      <p className="text-sm text-[var(--ink-soft)] [overflow-wrap:anywhere]">
        {meetingMethodLabel(card.meetingMethod)}
        {card.availability ? (
          <>
            {" · "}
            <SkillSwapText parts={skillSwapText(card.availability)} />
          </>
        ) : null}
      </p>

      <div className="mt-auto flex flex-wrap items-center gap-x-4">
        <Link href={`/posts/${card.postId}`} className={TEXT_LINK}>
          View skill swap<span className="sr-only"> from {author.fullName}</span>
          <span aria-hidden="true">→</span>
        </Link>
        {mine ? (
          <Link href={`/skillswap/${card.postId}/edit`} className={TEXT_LINK}>
            Edit<span className="sr-only"> your skill swap</span>
          </Link>
        ) : (
          <div className="ml-auto">
            <MessageButton studentId={author.id} studentName={author.fullName} compact />
          </div>
        )}
      </div>
    </article>
  );
}
