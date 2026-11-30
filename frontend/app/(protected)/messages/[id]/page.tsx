import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/modules/auth";
import { avatarInitial, avatarTint, ConversationView, getConversation } from "@/modules/messaging";
import styles from "@/modules/messaging/messages.module.css";
import { BackLink } from "@/modules/navigation/client";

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
    <section aria-labelledby="conversation-heading" className={styles.thread}>
      <div className={styles.threadHead}>
        <BackLink href="/messages" aria-label="Back to conversations" title="Back to conversations" className={styles.back}>
          <ArrowLeft size={20} strokeWidth={1.8} aria-hidden="true" />
        </BackLink>
        <span aria-hidden="true" className={styles.avatar} style={{ background: avatarTint(otherStudent.id) }}>
          {avatarInitial(otherStudent.name)}
        </span>
        <h2 id="conversation-heading" className={styles.threadName} dir="auto">
          <Link href={`/profile/${otherStudent.id}`}>{otherStudent.name}</Link>
        </h2>
      </div>

      <ConversationView
        key={conversation.id}
        conversationId={conversation.id}
        currentUserId={user.id}
        otherStudentId={otherStudent.id}
        otherStudentName={otherStudent.name}
        initialMessages={conversation.messages}
        initialHasEarlier={conversation.hasEarlier}
        lastReadAt={conversation.lastReadAt}
        renderedAt={new Date().toISOString()}
      />
    </section>
  );
}
