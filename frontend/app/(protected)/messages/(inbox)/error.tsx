"use client";

import { PageErrorState } from "@/modules/messaging/client";

export default function MessagesError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <PageErrorState
      error={error}
      retry={retry}
      event="messaging.inbox.render_failure"
      title="Your messages couldn't be loaded"
      reassurance="Your conversations are safe."
      back={{ href: "/home", label: "Back to home" }}
    />
  );
}
