import type { Metadata } from "next";
import { AppShell } from "@/components/AppShell";
import Link from "next/link";
import { requireUser } from "@/modules/auth";
import { MessageButton } from "@/modules/messaging";
import { getDisplayNames } from "@/modules/profiles";
import SaveButton from "../posts/[id]/save-button";
import { createClient } from "@/lib/supabase/server";
import { formatCampusDate } from "@/lib/campus-time";
import { log } from "@/modules/logging";

export const metadata: Metadata = {
  title: "Saved posts · CampusConnect",
};

type SavedPost = {
  id: string;
  author_id: string;
  title: string;
  body: string;
  category: string;
  created_at: string;
};

type SavedRow = {
  created_at: string;
  posts: SavedPost | SavedPost[] | null;
};

type SavedEvent = {
  id: string;
  title: string;
  starts_at: string;
  location: string;
  category: string;
  status: string;
};

type SavedEventRow = {
  event_id: string;
  reminder_enabled: boolean;
  reminder_minutes_before: number;
  events: SavedEvent | SavedEvent[] | null;
};

const eventDateFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Beirut",
  dateStyle: "medium",
  timeStyle: "short",
});

function reminderDescription(enabled: boolean, minutes: number): string {
  if (!enabled) return "Reminder off";
  if (minutes === 0) return "Reminder at event start";
  if (minutes === 1440) return "Reminder 1 day before";
  if (minutes === 60) return "Reminder 1 hour before";
  if (minutes === 120) return "Reminder 2 hours before";
  return `Reminder ${minutes} minutes before`;
}

export default async function SavedPage() {
  const user = await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("saved_posts")
    .select("created_at, posts!inner(id, author_id, title, body, category, created_at)")
    .eq("user_id", user.id)
    .eq("posts.status", "published")
    .order("created_at", { ascending: false });

  if (error) {
    log.error("saved.posts.read_failure", { code: error.code ?? null }, { userId: user.id });
    throw new Error("Failed to load saved posts.");
  }

  const saved = ((data ?? []) as SavedRow[]).flatMap((row) => {
    const post = Array.isArray(row.posts) ? row.posts[0] : row.posts;
    return post ? [post] : [];
  });

  // SCRUM-305: who wrote each post, for its Message button.
  const authorNames = await getDisplayNames(saved.map((post) => post.author_id));

  const { data: eventRows, error: eventError } = await supabase
    .from("saved_events")
    .select(
      "event_id, reminder_enabled, reminder_minutes_before, events(id, title, starts_at, location, category, status)",
    )
    .eq("student_id", user.id);

  if (eventError) {
    log.error("saved.events.read_failure", { code: eventError.code ?? null }, { userId: user.id });
    throw new Error("Failed to load saved events.");
  }

  const savedEvents = ((eventRows ?? []) as SavedEventRow[]).map((row) => ({
    ...row,
    event: Array.isArray(row.events) ? row.events[0] ?? null : row.events,
  }));
  savedEvents.sort((a, b) => {
    if (!a.event) return 1;
    if (!b.event) return -1;
    return a.event.starts_at.localeCompare(b.event.starts_at);
  });

  return (
    <AppShell>
<main id="main-content" className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6">
      <Link
        href="/home"
        className="mb-8 inline-flex min-h-11 items-center text-sm text-[var(--maroon)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)]"
      >
        ← Back to home
      </Link>

      <h1 className="mb-6 text-2xl font-semibold tracking-tight">
        Saved posts
      </h1>

      {saved.length === 0 ? (
        <div className="rounded-lg border border-[var(--border)] p-8 text-center">
          <p className="text-[var(--ink-soft)]">
            You haven&apos;t saved any posts yet.
          </p>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">
            Use Save on a post to keep it here for later.
          </p>
          <Link
            href="/home"
            className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-[var(--maroon)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--maroon-dark)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)]"
          >
            Browse the feed
          </Link>
        </div>
      ) : (
        <ul className="space-y-4">
          {saved.map((post) => (
            <li
              key={post.id}
              className="rounded-xl border border-[var(--border)] p-5"
            >
              <div className="mb-3 flex items-center justify-between gap-3">
                <span className="rounded-full bg-[var(--maroon-100)] px-3 py-1 text-xs font-medium text-[var(--maroon)]">
                  {post.category}
                </span>

                <time dateTime={post.created_at} className="text-xs text-[var(--ink-soft)]">
                  {formatCampusDate(post.created_at)}
                </time>
              </div>

              <Link
                href={`/posts/${post.id}`}
                className="rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)]"
              >
                <h2 className="mb-2 text-lg font-semibold hover:underline">
                  {post.title}
                </h2>
              </Link>

              <p className="line-clamp-3 whitespace-pre-wrap text-sm opacity-80">
                {post.body}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <SaveButton postId={post.id} initiallySaved variant="remove" />
                <MessageButton studentId={post.author_id} studentName={authorNames[post.author_id] ?? "CampusConnect student"} compact />
              </div>
            </li>
          ))}
        </ul>
      )}

      <section aria-labelledby="saved-events-heading" className="mt-12">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 id="saved-events-heading" className="text-2xl font-semibold tracking-tight">
            Saved events
          </h2>
          <Link href="/events" className="text-sm font-semibold text-[var(--maroon)] hover:underline">
            Browse events
          </Link>
        </div>
        {savedEvents.length === 0 ? (
          <div className="rounded-lg border border-[var(--border)] p-8 text-center">
            <p className="text-[var(--ink-soft)]">You haven&apos;t saved any events yet.</p>
          </div>
        ) : (
          <ul className="space-y-4">
            {savedEvents.map(({ event_id, event, reminder_enabled, reminder_minutes_before }) => (
              <li key={event_id} className="min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
                {event ? (
                  <>
                    <div className="mb-3 flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[var(--maroon-100)] px-3 py-1 text-xs font-medium text-[var(--maroon)]">
                        {event.category}
                      </span>
                      {event.status === "cancelled" && (
                        <span className="rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-800">
                          Cancelled
                        </span>
                      )}
                    </div>
                    <Link href={`/events/${event.id}`} className="font-semibold text-[var(--ink)] hover:underline">
                      {event.title}
                    </Link>
                    <p className="mt-2 text-sm text-[var(--ink-soft)]">
                      <time dateTime={event.starts_at}>
                        {eventDateFormatter.format(new Date(event.starts_at))}
                      </time>
                      {" · "}{event.location}
                    </p>
                  </>
                ) : (
                  <p className="font-semibold text-[var(--ink)]">
                    Event unavailable
                  </p>
                )}
                <p className="mt-3 text-sm text-[var(--ink-soft)]">
                  {reminderDescription(reminder_enabled, reminder_minutes_before)}
                  {reminder_enabled ? " (Asia/Beirut)" : ""}
                </p>
                {!event && (
                  <p className="mt-1 text-sm text-[var(--ink-soft)]">
                    Details may be restricted or the event may have been cancelled.
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
</AppShell>
  );
}
