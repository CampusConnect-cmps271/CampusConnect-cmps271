import type { ProfilePreview } from "@/modules/profiles";
import { PREVIEW_INTERESTS, posterFacts } from "../format";

/**
 * What the poster's public profile says, in one line: major, class year and
 * a few interests. Nothing the profile page doesn't already show; nothing at
 * all when they haven't added any of it.
 */
export function PosterFacts({ profile }: { profile: ProfilePreview }) {
  const facts = posterFacts(profile);
  const interests = profile.interests.slice(0, PREVIEW_INTERESTS);
  if (!facts && interests.length === 0) return null;

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--ink-soft)]">
      {facts ? <span>{facts}</span> : null}
      {interests.length > 0 ? (
        <ul aria-label={`${profile.fullName}'s interests`} className="flex min-w-0 flex-wrap gap-1">
          {interests.map((interest) => (
            <li
              key={interest}
              className="max-w-full break-words rounded-full bg-[var(--maroon-100)] px-2 py-0.5 font-medium text-[var(--maroon)]"
            >
              {interest}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
