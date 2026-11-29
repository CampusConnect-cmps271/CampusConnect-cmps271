"use client";

import { useActionState } from "react";
import { MessageCircle } from "lucide-react";
import type { StartConversationState } from "../actions";
import { PRIMARY_BUTTON } from "./styles";

type MessageButtonFormProps = {
  /** startConversation, already bound to the other student's id. */
  action: () => Promise<StartConversationState>;
  studentName: string;
};

/**
 * "Message <name>": the same size and style wherever it appears. A refusal
 * ("You can't message this student.") or a failure is said under it.
 */
export function MessageButtonForm({ action, studentName }: MessageButtonFormProps) {
  const [state, formAction, pending] = useActionState(action, null);

  return (
    <form action={formAction} className="flex flex-col items-start gap-1">
      <button type="submit" disabled={pending} aria-busy={pending || undefined} className={PRIMARY_BUTTON}>
        <MessageCircle aria-hidden="true" className="size-4" />
        {pending ? `Opening conversation with ${studentName}…` : `Message ${studentName}`}
      </button>

      {state?.error ? (
        <p role="alert" className="text-xs text-[var(--danger)]">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
