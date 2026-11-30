import { AppShell } from "@/components/AppShell";
import type { Metadata } from "next";
import Link from "next/link";
import RoleGate from "@/components/role-gate";
import { getMyProfile, getPinnedPost, PinnedPostCard, ProfileCard } from "@/modules/profiles";
import { ProfileFrame } from "@/modules/profiles/components/ProfileFrame";
import styles from "@/modules/profiles/profile.module.css";

export const metadata: Metadata = {
  title: "Profile · CampusConnect",
};

export default async function ProfilePage() {
  const profile = await getMyProfile();
  const pinnedPost = profile ? await getPinnedPost(profile) : null;

  return (
    <AppShell>
      <ProfileFrame>
        <div className={styles.links}>
          <RoleGate allow={["administrator"]}>
            <Link href="/admin" className={styles.linkSolid}>
              Manage user roles
            </Link>
          </RoleGate>

          <RoleGate allow={["moderator", "administrator"]}>
            <Link href="/moderation" className={styles.linkSoft}>
              Moderation queue
            </Link>
          </RoleGate>
        </div>

        {profile ? (
          <ProfileCard profile={profile} />
        ) : (
          <p role="alert" className={styles.alert}>
            Your profile isn&apos;t ready yet. Please try again in a moment.
          </p>
        )}

        {pinnedPost ? <PinnedPostCard post={pinnedPost} /> : null}
      </ProfileFrame>
    </AppShell>
  );
}
