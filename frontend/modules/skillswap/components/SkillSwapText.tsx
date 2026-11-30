import { Fragment } from "react";
import type { TextPart } from "../format";

/**
 * SkillSwap text with what the search matched in <mark>, and web addresses
 * as links named by their domain. They open in a new tab without the
 * referrer or any ranking credit (nofollow), since students write them.
 */
export function SkillSwapText({ parts }: { parts: TextPart[] }) {
  return parts.map((part, index) => {
    if (part.kind === "link") {
      return (
        <a
          key={index}
          href={part.href}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="font-semibold text-[var(--maroon)] underline underline-offset-2 hover:text-[var(--maroon-dark)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)]"
        >
          {part.domain}
          <span className="sr-only"> (opens in a new tab)</span>
          <span aria-hidden="true"> ↗</span>
        </a>
      );
    }

    return part.match ? (
      <mark key={index} className="rounded-sm bg-[var(--yellow-200)] px-0.5 text-[var(--ink)]">
        {part.text}
      </mark>
    ) : (
      <Fragment key={index}>{part.text}</Fragment>
    );
  });
}
