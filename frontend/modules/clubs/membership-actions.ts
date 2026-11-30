"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/modules/auth";
import { createClient } from "@/lib/supabase/server";
import { log } from "@/modules/logging";

/** The result of a Join or Leave: announced to screen readers, shown only when it failed. */
export type ClubMembershipState = { ok: boolean; message: string } | undefined;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Joins or leaves a club as a plain member (SCRUM-308). RLS decides who may:
 * only the student's own row, only in a verified club, not while suspended,
 * and never a representative's row. Joining twice or leaving twice is what
 * the student asked for, so neither is an error.
 */
export async function changeClubMembership(_state: ClubMembershipState, formData: FormData): Promise<ClubMembershipState> {
  const user = await requireUser();
  const clubId = String(formData.get("clubId") ?? "");
  const slug = String(formData.get("slug") ?? "");
  const name = String(formData.get("name") ?? "").slice(0, 120) || "the club";
  const intent = formData.get("intent");
  if (!UUID.test(clubId) || !SLUG.test(slug) || (intent !== "join" && intent !== "leave")) {
    return { ok: false, message: "That club couldn't be found. Reload the page and try again." };
  }

  const supabase = await createClient();
  const { error } =
    intent === "join"
      ? await supabase.from("club_memberships").insert({ club_id: clubId, user_id: user.id, role: "member" })
      : await supabase.from("club_memberships").delete().eq("club_id", clubId).eq("user_id", user.id).eq("role", "member");

  if (error && !(intent === "join" && error.code === "23505")) {
    log.warn("clubs.membership.rejected", { clubId, intent, code: error.code ?? null }, { userId: user.id });
    return {
      ok: false,
      message:
        error.code === "42501"
          ? intent === "join"
            ? "You can't join this club right now."
            : "You can't leave this club here."
          : "That didn't work. Please try again.",
    };
  }

  log.info("clubs.membership.changed", { clubId, intent }, { userId: user.id });
  revalidatePath(`/clubs/${slug}`);
  return { ok: true, message: intent === "join" ? `You joined ${name}.` : `You left ${name}.` };
}
