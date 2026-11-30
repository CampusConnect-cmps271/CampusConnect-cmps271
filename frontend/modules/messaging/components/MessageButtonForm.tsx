"use client";

import { useActionState } from "react";
import { MessageCircle } from "lucide-react";
import type { StartConversationState } from "../actions";

type MessageButtonFormProps = {
  /** startConversation, already bound to the other student's id. */
  action: () => Promise<StartConversationState>;
  studentName: string;
  /** Visible text instead of "Message"; it should name the student. */
  label?: string;
};

export function MessageButtonForm({ action, studentName, label }: MessageButtonFormProps) {
  const [state, formAction, pending] = useActionState(action, null);

  return (
    <form action={formAction}>
      <button
        type="submit"
        disabled={pending}
        className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#7A1E36] px-7 text-sm font-semibold text-white transition-transform hover:-translate-y-0.5 focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-[#C4496A] disabled:opacity-60"
      >
        <MessageCircle aria-hidden="true" className="size-4" />
        {pending ? (
          "Opening…"
        ) : label ? (
          label
        ) : (
          <>
            Message<span className="sr-only"> {studentName}</span>
          </>
        )}
      </button>

      {state?.error ? (
        <p role="alert" className="mt-2 text-xs text-red-600">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
