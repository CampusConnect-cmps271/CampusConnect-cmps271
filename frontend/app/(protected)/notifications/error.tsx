"use client";

import { PageErrorState } from "@/modules/messaging/client";

export default function NotificationsError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <PageErrorState
      error={error}
      retry={retry}
      event="notifications.page.render_failure"
      title="Your notifications couldn't be loaded"
      reassurance="Nothing was lost."
      back={{ href: "/home", label: "Back to home" }}
    />
  );
}
