import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { requireUser } from "@/modules/auth";
import {
  ArchiveControl,
  CommunityFrame,
  FeedPost,
  formatDate,
  getCommunityBySlug,
  getMembership,
  isModeratorOrAdmin,
  JoinToPostButton,
  listCommunityPosts,
  MAX_PAGES,
  MembershipControls,
  parsePages,
  plural,
  TopicBadge,
} from "@/modules/communities";
import { getMyUpvotedPostIds } from "@/modules/posts/feed";
import { getProfile } from "@/modules/profiles";
import styles from "@/modules/communities/communities-page.module.css";

type CommunityPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ pages?: string | string[]; notice?: string | string[] }>;
};

export async function generateMetadata({ params }: CommunityPageProps): Promise<Metadata> {
  const community = await getCommunityBySlug((await params).slug);
  return { title: `${community?.name ?? "Community"} · CampusConnect` };
}

export default async function CommunityPage({ params, searchParams }: CommunityPageProps) {
  const user = await requireUser();
  const { slug } = await params;
  const community = await getCommunityBySlug(slug);
  if (!community) notFound();

  const query = await searchParams;
  const pages = parsePages(query.pages);
  const notice = typeof query.notice === "string" ? query.notice : "";
  const isOwner = community.ownerId === user.id;
  const [membership, staff, owner, { posts, hasMore }] = await Promise.all([
    getMembership(community.id, user.id),
    isModeratorOrAdmin(),
    isOwner ? null : getProfile(community.ownerId).catch(() => null),
    listCommunityPosts(community.id, pages),
  ]);
  const upvoted = posts.length > 0 ? await getMyUpvotedPostIds(posts.map((post) => post.id)) : new Set<string>();

  const active = community.status === "active";
  const isMember = membership.role !== null;
  const courseHref = community.courseCode
    ? `/courses/${encodeURIComponent(community.courseCode.replace(/ /g, "-"))}`
    : null;

  return (
    <CommunityFrame backHref="/communities" backLabel="Communities">
      {notice === "created" || notice === "updated" || notice === "posted" ? (
        <p role="status" className={styles.notice}>
          {notice === "created" ? "Community created. You are now its owner and first member." : notice === "updated" ? "Community details updated." : "Post published to this community."}
        </p>
      ) : null}

      <header className={`${styles.card} ${styles.headCard}`}>
        <div className={styles.chipRow}>
          <TopicBadge community={community} />
          {courseHref ? (
            <Link href={courseHref} className="inline font-bold text-[#7A1E36] hover:underline">
              {community.courseCode} · {community.courseName}
            </Link>
          ) : null}
        </div>
        <h1 className={styles.headTitle}>{community.name}</h1>
        {community.description ? <p className={styles.about}>{community.description}</p> : null}
        <p className={styles.facts}>
          {plural(community.memberCount, "member")} · {plural(community.followerCount, "follower")} · Started by{" "}
          {isOwner ? (
            "you"
          ) : owner ? (
            <Link href={`/profile/${owner.id}`} className="font-bold text-[#7A1E36] hover:underline">
              {owner.fullName}
            </Link>
          ) : (
            "a CampusConnect student"
          )}
        </p>

        {!active ? (
          <p role="note" className={styles.note}>
            <strong>Archived</strong>
            {community.archivedAt ? ` on ${formatDate(community.archivedAt)}` : ""}. Its posts stay readable, but it takes no new members or posts.
          </p>
        ) : (
          <div className={styles.divider}>
            <MembershipControls communityId={community.id} slug={community.slug} name={community.name} membership={membership} />
            {isOwner || staff ? (
              <div className={styles.actionsRow}>
                {isOwner ? (
                  <Link
                    href={`/communities/${community.slug}/edit`}
                    className="inline-flex min-h-[38px] items-center rounded-full bg-[#F6E9EA] px-4 text-sm font-bold text-[#2B1720] transition-transform duration-[180ms] hover:-translate-y-0.5 focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-[#C4496A]"
                  >
                    Edit details
                  </Link>
                ) : null}
                <ArchiveControl communityId={community.id} slug={community.slug} name={community.name} />
              </div>
            ) : null}
          </div>
        )}
      </header>

      <section aria-labelledby="community-posts" className="flex flex-col gap-3">
        <div className={styles.sectionRow}>
          <h2 id="community-posts" className={styles.sectionTitle}>
            Posts
          </h2>
          {active && isMember ? (
            <Link href={`/communities/${community.slug}/new`} className={`${styles.pill} ${styles.primary} ${styles.btn}`}>
              <Plus size={18} strokeWidth={1.8} aria-hidden="true" />
              New post
            </Link>
          ) : active ? (
            <JoinToPostButton communityId={community.id} slug={community.slug} />
          ) : null}
        </div>

        {posts.length === 0 ? (
          <div className={styles.empty}>
            <p className={styles.emptyText}>
              No posts yet.{active && isMember ? " Write the first one." : ""}
            </p>
          </div>
        ) : (
          <ul className={styles.posts}>
            {posts.map((post) => (
              <li key={post.id}>
                <FeedPost post={post} upvoted={upvoted.has(post.id)} showCommunity={false} />
              </li>
            ))}
          </ul>
        )}

        {hasMore && pages < MAX_PAGES ? (
          <Link
            href={`/communities/${community.slug}?pages=${pages + 1}`}
            scroll={false}
            className={`${styles.pill} ${styles.soft} ${styles.more} ${styles.btn}`}
          >
            Load more
          </Link>
        ) : null}
      </section>
    </CommunityFrame>
  );
}
