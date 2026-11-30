"use client";

import { useActionState } from "react";
import { MessageCircle } from "lucide-react";
import type { StartConversationState } from "../actions";
import { PRIMARY_BUTTON } from "./styles";

type MessageButtonFormProps = {
  /** startConversation, already bound to the other student's id. */
  action: () => Promise<StartConversationState>;
  studentName: string;
  /** On a post card: an icon-only round button named "Message <name>". */
  compact?: boolean;
};

/**
 * "Message <name>": the same size and style wherever it appears, and a
 * smaller secondary one on post cards, where the card's own link is the main
 * action. A refusal ("You can't message this student.") or a failure is said
 * under it.
 */
export function MessageButtonForm({ action, studentName, compact = false }: MessageButtonFormProps) {
  const [state, formAction, pending] = useActionState(action, null);

  return (
    <form action={formAction} className="flex flex-col items-start gap-1">
      <button
        type="submit"
        disabled={pending}
        aria-busy={pending || undefined}
        aria-label={compact ? (pending ? `Opening conversation with ${studentName}` : `Message ${studentName}`) : undefined}
        title={compact ? "Message" : undefined}
        className={
          compact
            ? "inline-flex size-11 items-center justify-center rounded-full text-[#2B1720] transition-transform hover:-translate-y-0.5 disabled:opacity-60 focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-[#C4496A]"
            : PRIMARY_BUTTON
        }
      >
        <MessageCircle aria-hidden="true" className={compact ? "size-[18px]" : "size-4"} />
        {compact ? null : pending ? (
          `Opening conversation with ${studentName}…`
        ) : (
          `Message ${studentName}`
        )}
      </button>

      {state?.error ? (
        <p role="alert" className="text-xs text-[var(--danger)]">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
