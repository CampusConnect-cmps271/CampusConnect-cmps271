import { skillSwapText } from "../format";
import { getSkillSwapDetails } from "../queries";
import { meetingMethodLabel } from "../schema";
import { SkillSwapNotice } from "./SkillSwapNotice";
import { SkillSwapText } from "./SkillSwapText";

type SkillSwapDetailsProps = {
  postId: string;
  /** The post's body, shown as it is if the details cannot be read. */
  body: string;
};

const BOX_LABEL_CLASS = "text-xs font-semibold uppercase tracking-wide opacity-70";
const BOX_TEXT_CLASS = "mt-1 whitespace-pre-wrap leading-7 [overflow-wrap:anywhere]";

/**
 * A SkillSwap post's two boxes, meeting method, availability and extra
 * details, in place of the plain body. Web addresses in them are links named
 * by their domain; nothing becomes a mail or phone link. The post page's own
 * "Message <name>" reaches the author (SCRUM-304: one Message button per
 * page), and its Report button reports the post. "Skill swap posted." or
 * "Changes saved." is said here after the author's own save.
 */
export async function SkillSwapDetails({ postId, body }: SkillSwapDetailsProps) {
  const swap = await getSkillSwapDetails(postId);

  if (!swap) {
    return <div className="whitespace-pre-wrap break-words leading-7">{body}</div>;
  }

  return (
    <section aria-label="Skill swap" className="flex flex-col gap-4">
      <SkillSwapNotice />

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-[var(--maroon)]/40 bg-[var(--maroon)]/10 p-4">
          <h2 className={BOX_LABEL_CLASS}>Can teach</h2>
          <p className={BOX_TEXT_CLASS}>
            <SkillSwapText parts={skillSwapText(swap.canTeach)} />
          </p>
        </div>
        <div className="rounded-lg border border-[var(--border)] bg-[var(--maroon-50)] p-4">
          <h2 className={BOX_LABEL_CLASS}>Wants to learn</h2>
          <p className={BOX_TEXT_CLASS}>
            <SkillSwapText parts={skillSwapText(swap.wantsToLearn)} />
          </p>
        </div>
      </div>

      <dl className="grid gap-2 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-4">
        <dt className="font-semibold">Meeting</dt>
        <dd>{meetingMethodLabel(swap.meetingMethod)}</dd>
        {swap.availability ? (
          <>
            <dt className="font-semibold">Availability</dt>
            <dd className="[overflow-wrap:anywhere]">
              <SkillSwapText parts={skillSwapText(swap.availability)} />
            </dd>
          </>
        ) : null}
      </dl>

      {swap.details ? (
        <div>
          <h2 className={BOX_LABEL_CLASS}>Extra details</h2>
          <p className={BOX_TEXT_CLASS}>
            <SkillSwapText parts={skillSwapText(swap.details)} />
          </p>
        </div>
      ) : null}
    </section>
  );
}
