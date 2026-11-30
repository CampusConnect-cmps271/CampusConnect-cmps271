import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/modules/auth";
import { CommunityForm, CommunityFrame, getCommunityBySlug, updateCommunity } from "@/modules/communities";
import styles from "@/modules/communities/communities-page.module.css";

type EditCommunityPageProps = {
  params: Promise<{ slug: string }>;
};

export const metadata: Metadata = {
  title: "Edit community · CampusConnect",
};

export default async function EditCommunityPage({ params }: EditCommunityPageProps) {
  const user = await requireUser();
  const { slug } = await params;
  const community = await getCommunityBySlug(slug);
  if (!community) notFound();
  // Only the owner edits, and only while the community is active.
  if (community.ownerId !== user.id || community.status !== "active") redirect(`/communities/${community.slug}`);

  const back = `/communities/${community.slug}`;
  return (
    <CommunityFrame backHref={back} backLabel={community.name}>
      <h1 className={styles.heading}>Edit details</h1>
      <div className={`${styles.card} ${styles.formCard}`}>
        <CommunityForm
          action={updateCommunity.bind(null, community.id, community.slug)}
          initialValues={{
            name: community.name,
            description: community.description ?? "",
            topic: community.topic,
            courseId: community.courseId ?? "",
            courseLabel: community.courseCode ? `${community.courseCode} · ${community.courseName ?? ""}` : "",
          }}
          submitLabel="Save changes"
          pendingLabel="Saving…"
          cancelHref={back}
        />
      </div>
    </CommunityFrame>
  );
}
