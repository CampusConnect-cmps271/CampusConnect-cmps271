import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Plus } from "lucide-react";
import { requireUser } from "@/modules/auth";
import {
  communitiesHref,
  discoverCommunities,
  FeedPost,
  FindForm,
  findCourseByCode,
  listAllCommunityPosts,
  listFollowingFeed,
  listMyCommunities,
  listSuggestions,
  MAX_PAGES,
  membershipLabel,
  parseDirectorySearch,
  parseMain,
  parsePages,
  parsePostFeed,
  TOPIC_LABELS,
  WritePostPicker,
  type CommunitiesView,
  type CommunitySummary,
  type Membership,
} from "@/modules/communities";
import { plural } from "@/modules/communities/components/styles";
import { getMyUpvotedPostIds } from "@/modules/posts/feed";
import styles from "@/modules/communities/communities-page.module.css";

export const metadata: Metadata = {
  title: "Communities · CampusConnect",
};

type Param = string | string[] | undefined;

type CommunitiesPageProps = {
  searchParams: Promise<Record<string, Param>>;
};

const BROWSE_ALL = "/communities?view=find";

function topicName(community: CommunitySummary) {
  return community.topic === "course" && community.courseCode ? community.courseCode : TOPIC_LABELS[community.topic];
}

export default async function CommunitiesPage({ searchParams }: CommunitiesPageProps) {
  const user = await requireUser();
  const params = await searchParams;
  const main = parseMain(params);
  const search = parseDirectorySearch(params);
  const filtered = Boolean(search.q || search.topic);
  const view: CommunitiesView = {
    main,
    search,
    // In Find the filters are always applied; the address keeps whichever are set.
    searched: main === "find" && (filtered || search.sort === "active"),
    posts: parsePostFeed(params.posts),
    feed: parsePages(params.feed),
  };

  // Only what the open half needs is read, in parallel.
  const [mine, feed, discovered, suggestions] = await Promise.all([
    listMyCommunities(user.id),
    main === "feed" ? (view.posts === "all" ? listAllCommunityPosts(view.feed) : listFollowingFeed(user.id, view.feed)) : null,
    main === "find" ? discoverCommunities(search) : null,
    main === "find" && !filtered ? listSuggestions(user.id) : [],
  ]);
  const upvoted = feed && feed.posts.length > 0 ? await getMyUpvotedPostIds(feed.posts.map((post) => post.id)) : new Set<string>();
  // A search for a course code that finds nothing invites the student to start its first community.
  const inviteCourse = discovered?.communities.length === 0 && search.q ? await findCourseByCode(search.q) : null;

  const memberships = new Map<string, Membership>(mine.map(({ community, membership }) => [community.id, membership]));
  // The post picker offers the active communities the student can post in.
  const postable = mine
    .filter(({ community, membership }) => membership.role !== null && community.status === "active")
    .map(({ community }) => ({ slug: community.slug, name: community.name }));

  function relation(community: CommunitySummary) {
    const membership = memberships.get(community.id);
    if (membership?.role === "owner") return "You own this →";
    return (membership ? membershipLabel(membership) : null) ?? "View →";
  }

  return (
    <div className={styles.root} data-warm-page data-communities-page data-back-bubble>
      <main className={styles.page}>
        <Link href="/home" aria-label="Campus home" title="Campus home" className={styles.backBubble}>
          <ArrowLeft size={20} strokeWidth={1.8} aria-hidden="true" />
        </Link>

        <div className={styles.top}>
          <h1 id="communities-heading" className={styles.heading}>
            Communities
          </h1>
          <Link href="/communities/new" className={`${styles.pill} ${styles.primary} ${styles.btn}`}>
            <Plus size={18} strokeWidth={1.8} aria-hidden="true" />
            Start a community
          </Link>
        </div>

        <nav aria-label="Communities view" className={styles.switch}>
          {(
            [
              ["feed", "My feed", "/communities"],
              ["find", "Find communities", BROWSE_ALL],
            ] as const
          ).map(([id, label, href]) => (
            <Link
              key={id}
              href={href}
              aria-current={main === id ? "page" : undefined}
              className={`${styles.switchItem} ${styles.btn} ${main === id ? styles.switchOn : ""}`}
            >
              {label}
            </Link>
          ))}
        </nav>

        {main === "feed" ? (
          <div className={styles.feedLayout}>
            <aside aria-labelledby="your-communities" className={`${styles.card} ${styles.side}`}>
              <h2 id="your-communities" className={styles.sideTitle}>
                Your communities
              </h2>
              {mine.length === 0 ? (
                <p className={styles.emptyText}>You haven&apos;t joined or followed a community yet.</p>
              ) : (
                <ul className={styles.mine}>
                  {mine.map(({ community, membership }) => (
                    <li key={community.id}>
                      <Link href={`/communities/${community.slug}`} className={styles.mineItem}>
                        <strong>{community.name}</strong>
                        <span className={styles.mineMeta}>
                          {[membershipLabel(membership), plural(community.memberCount, "member"), plural(community.followerCount, "follower")]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <Link href={BROWSE_ALL} className={`${styles.pill} ${styles.ghost} ${styles.btn}`}>
                <Plus size={18} strokeWidth={1.8} aria-hidden="true" />
                Find more
              </Link>
            </aside>

            <section id="posts" aria-label="Posts" className={styles.main}>
              <div className={`${styles.card} ${styles.composer}`}>
                <WritePostPicker communities={postable} />
              </div>

              <nav aria-label="Show posts from" className={styles.tabs}>
                {(
                  [
                    ["following", "Following"],
                    ["all", "All communities"],
                  ] as const
                ).map(([value, label]) => (
                  <Link
                    key={value}
                    href={communitiesHref(view, { posts: value, feed: 1 }, "posts")}
                    scroll={false}
                    aria-current={view.posts === value ? "page" : undefined}
                    className={`${styles.tab} ${styles.btn} ${view.posts === value ? styles.tabOn : ""}`}
                  >
                    {label}
                  </Link>
                ))}
              </nav>

              {feed && feed.posts.length === 0 ? (
                <div className={styles.empty}>
                  <p className={styles.emptyText}>
                    {view.posts === "all"
                      ? "No community posts yet."
                      : mine.some(({ membership }) => membership.following)
                        ? "No posts yet in the communities you follow."
                        : "Follow a community to see its newest posts here."}
                  </p>
                  {view.posts === "following" && mine.length === 0 ? (
                    <Link href={BROWSE_ALL} className={`${styles.pill} ${styles.primary} ${styles.btn}`}>
                      Find communities
                    </Link>
                  ) : null}
                </div>
              ) : (
                <ul
                  aria-label={view.posts === "all" ? "Posts from all communities" : "Posts from communities you follow"}
                  className={styles.posts}
                >
                  {feed?.posts.map((post) => (
                    <li key={post.id}>
                      <FeedPost post={post} upvoted={upvoted.has(post.id)} />
                    </li>
                  ))}
                </ul>
              )}
              {feed?.hasMore && view.feed < MAX_PAGES ? (
                <Link
                  href={communitiesHref(view, { feed: view.feed + 1 }, "posts")}
                  scroll={false}
                  className={`${styles.pill} ${styles.soft} ${styles.more} ${styles.btn}`}
                >
                  Load more
                </Link>
              ) : null}
            </section>
          </div>
        ) : (
          <div id="find" className={styles.find}>
            <FindForm search={search} postsAll={view.posts === "all"} />

            {suggestions.length > 0 ? (
              <section aria-labelledby="suggested-communities" className="flex flex-col gap-2">
                <h2 id="suggested-communities" className={styles.subHeading}>
                  Suggested for you
                </h2>
                <ul className={styles.results}>
                  {suggestions.map(({ community, reason }) => (
                    <li key={community.id}>
                      <Link href={`/communities/${community.slug}`} className={styles.result}>
                        <span className={styles.resultText}>
                          <span className={styles.resultName}>{community.name}</span>
                          <span className={styles.reason}>{reason}</span>
                        </span>
                        <span className={styles.relation}>View →</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {discovered && discovered.communities.length === 0 ? (
              <div className={styles.empty}>
                <p className={styles.emptyText}>
                  {filtered
                    ? `No communities match${search.q ? ` “${search.q}”` : ""}${search.topic ? ` in ${TOPIC_LABELS[search.topic]}` : ""}.`
                    : "No communities yet."}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {filtered ? (
                    <Link href={BROWSE_ALL} className={`${styles.pill} ${styles.primary} ${styles.btn}`}>
                      Browse all
                    </Link>
                  ) : null}
                  <Link
                    href={inviteCourse ? `/communities/new?course=${encodeURIComponent(inviteCourse.code.replace(/ /g, "-"))}` : "/communities/new"}
                    className={`${styles.pill} ${filtered ? styles.soft : styles.primary} ${styles.btn}`}
                  >
                    {inviteCourse ? `Start the first community for ${inviteCourse.code}` : filtered ? "Start one" : "Start the first one"}
                  </Link>
                </div>
              </div>
            ) : discovered ? (
              <>
                <ul aria-label="Communities found" className={styles.results}>
                  {discovered.communities.map((community) => (
                    <li key={community.id}>
                      <Link href={`/communities/${community.slug}`} className={styles.result}>
                        <span className={styles.resultText}>
                          <span className={styles.resultName}>{community.name}</span>
                          <span className={styles.resultMeta}>
                            {[topicName(community), plural(community.memberCount, "member"), plural(community.followerCount, "follower")].join(" · ")}
                          </span>
                          {community.description ? <p className={styles.resultAbout}>{community.description}</p> : null}
                        </span>
                        <span className={styles.relation}>{relation(community)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
                {discovered.hasMore && search.pages < MAX_PAGES ? (
                  <Link
                    href={communitiesHref(view, { pages: search.pages + 1 }, "find")}
                    scroll={false}
                    className={`${styles.pill} ${styles.soft} ${styles.more} ${styles.btn}`}
                  >
                    Load more
                  </Link>
                ) : null}
              </>
            ) : null}
          </div>
        )}
      </main>
    </div>
  );
}
