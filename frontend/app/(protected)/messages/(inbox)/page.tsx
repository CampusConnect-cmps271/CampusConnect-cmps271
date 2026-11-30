import type { Metadata } from "next";
import { requireUser } from "@/modules/auth";
import { inboxTitle, listMyConversations } from "@/modules/messaging";
import styles from "@/modules/messaging/messages.module.css";

export async function generateMetadata(): Promise<Metadata> {
  // Metadata can resolve before the layout's check; a signed-out visitor must reach login.
  await requireUser();
  // The layout already read the list; this is the same cached read.
  const conversations = await listMyConversations();
  return { title: inboxTitle(conversations.filter((conversation) => conversation.unread).length) };
}

/** The pane beside the list when no conversation is open (desktop; a phone shows only the list). */
export default function MessagesPage() {
  return <div className={styles.pick}>Choose a conversation</div>;
}
