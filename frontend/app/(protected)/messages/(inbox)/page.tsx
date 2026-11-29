import type { Metadata } from "next";
import { AppShell } from "@/components/AppShell";
import { requireUser } from "@/modules/auth";
import { inboxTitle, InboxList, InboxLiveRefresh, listMyConversations, unreadText } from "@/modules/messaging";

const unreadCount = (conversations: { unread: boolean }[]) => conversations.filter((conversation) => conversation.unread).length;

export async function generateMetadata(): Promise<Metadata> {
  // Metadata can resolve before the layout's check; a signed-out visitor must reach login.
  await requireUser();
  return { title: inboxTitle(unreadCount(await listMyConversations())) };
}

export default async function MessagesPage() {
  await requireUser();
  const conversations = await listMyConversations();
  const unread = unreadText(unreadCount(conversations));

  return (
    <AppShell>
      <main id="main-content" className="flex-1 px-4 py-6 sm:px-8 sm:py-8">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="text-2xl font-bold text-[var(--ink)]">Messages</h1>
            {/* Refreshed live by InboxLiveRefresh, and said when it changes. */}
            <p aria-live="polite" className="text-sm font-semibold text-[var(--maroon)]">
              {unread}
            </p>
          </div>
          <InboxList conversations={conversations} now={new Date()} />
          <InboxLiveRefresh />
        </div>
      </main>
    </AppShell>
  );
}
