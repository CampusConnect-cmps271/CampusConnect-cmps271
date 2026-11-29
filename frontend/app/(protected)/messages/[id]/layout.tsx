import { notFound } from "next/navigation";
import { isMyConversation } from "@/modules/messaging";

/**
 * Checks the conversation is the student's before anything streams, so an
 * unknown or someone else's conversation is a real 404. The page below has a
 * loading screen, and once that shows the status can no longer change. The
 * row read is shared with the page (React cache), so this costs no query.
 */
export default async function ConversationLayout({ children, params }: LayoutProps<"/messages/[id]">) {
  const { id } = await params;
  if (!(await isMyConversation(id))) notFound();
  return children;
}
