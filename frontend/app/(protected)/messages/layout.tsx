import type { ReactNode } from "react";
import { requireUser } from "@/modules/auth";
import { ConversationList, listMyConversations, MessagesShell } from "@/modules/messaging";

/**
 * Wraps every Messages page. The conversation list is read here once, so
 * moving between conversations does not read it again; a thread page reads
 * only its own conversation.
 */
export default async function MessagesLayout({ children }: { children: ReactNode }) {
  await requireUser();
  const conversations = await listMyConversations();

  return (
    <MessagesShell
      hasConversations={conversations.length > 0}
      unreadConversations={conversations.filter((conversation) => conversation.unread).length}
      list={conversations.length > 0 ? <ConversationList conversations={conversations} now={new Date().toISOString()} /> : null}
    >
      {children}
    </MessagesShell>
  );
}
