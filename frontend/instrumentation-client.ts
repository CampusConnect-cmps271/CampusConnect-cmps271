import { reportClientError } from "@/modules/logging/client";
import { startBrowserSentry } from "@/modules/sentry/client";

try {
  // Sentry in the browser (SCRUM-317): errors only, scrubbed, no tracing,
  // Session Replay or profiling. The SDK loads after the page starts, so it
  // never slows the first load. The values are build-time constants: with no
  // DSN this whole block is left out of the bundle.
  if (process.env.NEXT_PUBLIC_SENTRY_DSN && process.env.NEXT_PUBLIC_SENTRY_ENABLED !== "false") {
    void startBrowserSentry();
  }
} catch {
  // Monitoring setup must never prevent the application from hydrating.
}

try {
  window.addEventListener("error", (event) => {
    reportClientError(
      "frontend.error.uncaught",
      event.error ?? new Error(event.message || "Unknown browser error"),
      {
        filename: event.filename || undefined,
        line: event.lineno || undefined,
        column: event.colno || undefined,
      },
    );
  });

  window.addEventListener("unhandledrejection", (event) => {
    reportClientError("frontend.error.unhandled_rejection", event.reason);
  });
} catch {
  // Monitoring setup must never prevent the application from hydrating.
}
