"use client";

import { PageErrorState } from "@/modules/messaging/client";

export default function ConversationError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <PageErrorState
      error={error}
      retry={retry}
      event="messaging.conversation.render_failure"
      title="This conversation couldn't be loaded"
      reassurance="Your messages are safe."
      back={{ href: "/messages", label: "Back to inbox" }}
    />
  );
}
