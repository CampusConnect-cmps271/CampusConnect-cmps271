import { requireUser } from "@/modules/auth";
import { startConversation } from "../actions";
import { isStudentSuspended } from "../queries";
import { MessageButtonForm } from "./MessageButtonForm";

type MessageButtonProps = {
  studentId: string;
  /** Shown on the button: "Message Maya Saleh". */
  studentName: string;
  /**
   * A post card in a list (feed, SkillSwap, communities, Saved, search): a
   * smaller "Message" whose accessible name still says who. Lists skip the
   * suspension check: students can't see a suspended student's posts, so a
   * card never shows one to them, and the database refuses the message anyway.
   */
  compact?: boolean;
};

/**
 * "Message <name>" for another student's profile, post or post card: opens
 * the conversation with them, creating it the first time. Renders nothing for
 * your own, or for a student who is suspended and can't be messaged.
 */
export async function MessageButton({ studentId, studentName, compact = false }: MessageButtonProps) {
  const user = await requireUser();
  if (studentId.toLowerCase() === user.id) return null;
  if (!compact && (await isStudentSuspended(studentId))) return null;

  return (
    <MessageButtonForm action={startConversation.bind(null, studentId)} studentName={studentName} compact={compact} />
  );
}
