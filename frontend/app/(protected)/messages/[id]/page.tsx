import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { requireUser } from "@/modules/auth";
import { ConversationView, getConversation, initialOf } from "@/modules/messaging";

type ConversationPageProps = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({
  params,
}: ConversationPageProps): Promise<Metadata> {
  // Metadata can resolve before the layout's check; a signed-out visitor
  // must reach login, not a failed lookup.
  await requireUser();
  const { id } = await params;
  const conversation = await getConversation(id);

  return {
    title: conversation
      ? `${conversation.otherStudent.name} · Messages · CampusConnect`
      : "Messages · CampusConnect",
  };
}

export default async function ConversationPage({ params }: ConversationPageProps) {
  const user = await requireUser();
  const { id } = await params;

  // Unknown ids and other students' conversations look the same: not found.
  const conversation = await getConversation(id);
  if (!conversation) notFound();

  const { otherStudent } = conversation;

  return (
    <AppShell>
      <main id="main-content" className="flex-1 px-4 py-4 sm:px-8 sm:py-8">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-2 sm:gap-4">
          <Link
            href="/messages"
            className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-md text-sm font-semibold text-[var(--maroon)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)]"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            Back to inbox
          </Link>

          <section
            aria-labelledby="conversation-heading"
            className="overflow-hidden rounded-xl border border-[var(--border)] bg-white text-[var(--ink)] shadow-[var(--shadow-sm)]"
          >
            <header className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-3">
              <span
                aria-hidden="true"
                className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--maroon-100)] font-[family-name:var(--font-heading)] text-base font-bold text-[var(--maroon)]"
              >
                {initialOf(otherStudent.name)}
              </span>
              <h1 id="conversation-heading" className="min-w-0 break-words text-lg font-semibold">
                <Link
                  href={`/profile/${otherStudent.id}`}
                  className="inline-flex min-h-11 items-center rounded-sm hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)]"
                >
                  {otherStudent.name}
                </Link>
              </h1>
            </header>

            <ConversationView
              key={conversation.id}
              conversationId={conversation.id}
              currentUserId={user.id}
              otherStudentName={otherStudent.name}
              initialMessages={conversation.messages}
              initialHasEarlier={conversation.hasEarlier}
              lastReadAt={conversation.lastReadAt}
              renderedAt={new Date().toISOString()}
            />
          </section>
        </div>
      </main>
    </AppShell>
  );
}
