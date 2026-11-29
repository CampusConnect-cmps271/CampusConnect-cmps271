import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { requireUser } from "@/modules/auth";
import {
  getMyNotification,
  listMyNotifications,
  NotificationCenter,
  notificationSentence,
} from "@/modules/notifications";

export const metadata: Metadata = {
  title: "Notifications · CampusConnect",
};

type NotificationsPageProps = {
  searchParams: Promise<{ removed?: string }>;
};

const LINK = "inline-flex min-h-11 items-center rounded-md font-semibold text-[var(--maroon)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)]";

export default async function NotificationsPage({ searchParams }: NotificationsPageProps) {
  await requireUser();
  const { removed } = await searchParams;

  const [items, removedNotice] = await Promise.all([
    listMyNotifications(),
    typeof removed === "string" ? getMyNotification(removed) : null,
  ]);

  return (
    <AppShell>
      <main id="main-content" className="flex-1 px-4 py-6 sm:px-8 sm:py-8">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
          <h1 className="text-2xl font-bold text-[var(--ink)]">Notifications</h1>

          {removedNotice?.type === "content_removed" ? (
            <div role="status" className="rounded-xl border border-[var(--maroon-200)] bg-[var(--maroon-50)] p-4 text-[var(--ink)]">
              <p className="font-semibold">{notificationSentence(removedNotice)}.</p>
              <p className="mt-1 text-sm text-[var(--ink-soft)]">
                It is no longer visible to other students, so there is nothing to open. If you think this was a mistake,
                contact a moderator.
              </p>
            </div>
          ) : null}

          <NotificationCenter initialItems={items} renderedAt={new Date().toISOString()} />

          {items.length === 0 ? (
            <p className="flex flex-wrap items-center justify-center gap-x-4 text-center text-sm text-[var(--ink-soft)]">
              <span>Messages, replies to you and reminders for saved events show up here.</span>
              <Link href="/home" className={LINK}>
                Browse the feed
              </Link>
              <Link href="/events" className={LINK}>
                Find events
              </Link>
            </p>
          ) : null}
        </div>
      </main>
    </AppShell>
  );
}
