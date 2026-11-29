"use client";

import { useActionState } from "react";
import { MessageCircle } from "lucide-react";
import type { StartConversationState } from "../actions";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "./styles";

type MessageButtonFormProps = {
  /** startConversation, already bound to the other student's id. */
  action: () => Promise<StartConversationState>;
  studentName: string;
  /** On a post card: "Message", secondary, with the name for screen readers. */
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
        className={compact ? `${SECONDARY_BUTTON} px-3` : PRIMARY_BUTTON}
      >
        <MessageCircle aria-hidden="true" className="size-4" />
        {compact ? (
          pending ? (
            <>
              Opening…<span className="sr-only"> conversation with {studentName}</span>
            </>
          ) : (
            <>
              Message<span className="sr-only"> {studentName}</span>
            </>
          )
        ) : pending ? (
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
