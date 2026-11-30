import { AppShell } from "@/components/AppShell";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/modules/auth";
import { MessageButton } from "@/modules/messaging";
import { getPinnedPost, getProfile, PinnedPostCard, ProfileView } from "@/modules/profiles";
import { ProfileFrame } from "@/modules/profiles/components/ProfileFrame";

type StudentProfilePageProps = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({
  params,
}: StudentProfilePageProps): Promise<Metadata> {
  // Metadata can resolve before the layout's check; a signed-out visitor
  // must reach login, not a failed profile read.
  await requireUser();
  const { id } = await params;
  const profile = await getProfile(id);

  return {
    title: profile ? `${profile.fullName} · CampusConnect` : "Profile · CampusConnect",
  };
}

export default async function StudentProfilePage({
  params,
}: StudentProfilePageProps) {
  const user = await requireUser();
  const { id } = await params;

  // Your own profile is the editable one.
  if (id.toLowerCase() === user.id) redirect("/profile");

  const profile = await getProfile(id);
  if (!profile) notFound();

  const pinnedPost = await getPinnedPost(profile);

  return (
    <AppShell>
      <ProfileFrame>
        <ProfileView profile={profile}>
          <MessageButton studentId={profile.id} studentName={profile.fullName} />
        </ProfileView>

        {pinnedPost ? <PinnedPostCard post={pinnedPost} /> : null}
      </ProfileFrame>
    </AppShell>
  );
}
