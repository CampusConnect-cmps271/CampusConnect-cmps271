"use client";

import { useActionState } from "react";
import { changeClubMembership, type ClubMembershipState } from "../membership-actions";

/**
 * One button: Join club, or Leave club once the student is a member. The
 * result is announced to screen readers; only a failure is shown.
 */
export function MembershipButton({ clubId, slug, name, member }: { clubId: string; slug: string; name: string; member: boolean }) {
  const [state, formAction, pending] = useActionState<ClubMembershipState, FormData>(changeClubMembership, undefined);
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="clubId" value={clubId} />
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="name" value={name} />
      <input type="hidden" name="intent" value={member ? "leave" : "join"} />
      <button
        disabled={pending}
        className={`min-h-11 rounded-lg px-4 py-2 text-sm font-semibold disabled:cursor-wait disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)] ${
          member ? "border border-[var(--border)] bg-white text-[var(--maroon)]" : "bg-[var(--maroon)] text-white"
        }`}
      >
        {pending ? (member ? "Leaving…" : "Joining…") : member ? "Leave club" : "Join club"}
      </button>
      <p role="status" className="sr-only">
        {state?.ok ? state.message : ""}
      </p>
      {state && !state.ok ? (
        <p role="alert" className="text-sm text-[var(--danger)]">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
