"use client";

import { CircleCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { NOTICES, readNotice, type Notice } from "../format";

/**
 * "Skill swap posted.", "Changes saved." or "Skill swap deleted." after the
 * student's own action, read from ?notice= and then taken out of the URL, so
 * a refresh or a shared link doesn't repeat it. The region is there from the
 * start and filled after mount, so screen readers announce it.
 */
export function SkillSwapNotice() {
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    const url = new URL(window.location.href);
    const found = readNotice(url.searchParams.get("notice"));
    if (!found) return;
    // The URL is read in the browser after mount, on purpose: see above.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNotice(found);
    url.searchParams.delete("notice");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }, []);

  return (
    <p
      role="status"
      className={
        notice
          ? "flex items-center gap-2 rounded-lg border border-[var(--success)] bg-[var(--success-50)] px-3 py-2 text-sm font-semibold text-[var(--success)]"
          : "sr-only"
      }
    >
      {notice ? (
        <>
          <CircleCheck aria-hidden="true" className="size-4 shrink-0" />
          {NOTICES[notice]}
        </>
      ) : null}
    </p>
  );
}
