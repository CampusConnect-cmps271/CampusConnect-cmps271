"use client";

import { useEffect } from "react";
import { reportClientError } from "@/modules/logging/client";
import { captureClientError } from "@/modules/sentry/client";

export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    // Sentry too (SCRUM-317); its event id links our log entry to the event.
    // The log is written either way, within a few seconds at most.
    void captureClientError(error, error.digest).then((sentryEventId) => {
      reportClientError("frontend.error.global_boundary", error, {
        digest: error.digest,
        ...(sentryEventId ? { sentry_event_id: sentryEventId } : {}),
      });
    });
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          alignItems: "center",
          background: "#f3f4f6",
          color: "#111827",
          display: "flex",
          fontFamily: "Arial, sans-serif",
          justifyContent: "center",
          margin: 0,
          minHeight: "100vh",
          padding: "24px",
        }}
      >
        <main id="main-content" style={{ maxWidth: "520px", textAlign: "center" }}>
          <title>CampusConnect error</title>
          <h1>CampusConnect could not load</h1>
          <p>The error was recorded so the team can investigate it.</p>
          <button type="button" onClick={() => retry()}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
