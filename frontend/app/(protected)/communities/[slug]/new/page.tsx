import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/modules/auth";
import {
  ARCHIVED_MESSAGE,
  CommunityFrame,
  CommunityPostForm,
  createCommunityPost,
  getCommunityBySlug,
  getMembership,
  MembershipControls,
} from "@/modules/communities";
import styles from "@/modules/communities/communities-page.module.css";

type NewCommunityPostPageProps = {
  params: Promise<{ slug: string }>;
};

export const metadata: Metadata = {
  title: "New community post · CampusConnect",
};

export default async function NewCommunityPostPage({ params }: NewCommunityPostPageProps) {
  const user = await requireUser();
  const { slug } = await params;
  const community = await getCommunityBySlug(slug);
  if (!community) notFound();

  const membership = await getMembership(community.id, user.id);
  const active = community.status === "active";
  const back = `/communities/${community.slug}`;

  return (
    <CommunityFrame backHref={back} backLabel={community.name}>
      <h1 className={styles.heading}>New post in {community.name}</h1>

      {!active ? (
        <p className={styles.note}>{ARCHIVED_MESSAGE}</p>
      ) : membership.role === null ? (
        <section aria-labelledby="join-to-post" className={`${styles.card} ${styles.formCard} ${styles.formWrap}`}>
          <h2 id="join-to-post" className={styles.sectionTitle}>
            Join to post
          </h2>
          <p className={styles.about}>Only members can post in {community.name}.</p>
          <MembershipControls communityId={community.id} slug={community.slug} name={community.name} membership={membership} />
        </section>
      ) : (
        <div className={`${styles.card} ${styles.formCard}`}>
          <CommunityPostForm action={createCommunityPost.bind(null, community.id, community.slug)} cancelHref={back} />
        </div>
      )}
    </CommunityFrame>
  );
}
