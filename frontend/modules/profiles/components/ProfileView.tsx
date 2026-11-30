import type { ReactNode } from "react";
import type { Profile } from "../types";
import { ProfileSummary } from "./ProfileSummary";

/** Another student's profile, read-only. The same card as the owner's, with their action (Message) in place of Edit. */
export function ProfileView({ profile, children }: { profile: Profile; children?: ReactNode }) {
  return <ProfileSummary profile={profile}>{children}</ProfileSummary>;
}
