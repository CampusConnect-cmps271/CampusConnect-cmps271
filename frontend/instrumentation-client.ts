import * as Sentry from "@sentry/nextjs";
import { reportClientError } from "@/modules/logging/client";
import { sentryOptions } from "@/modules/sentry/client";

try {
  // Sentry in the browser (SCRUM-317): errors only, scrubbed, no tracing,
  // Session Replay or profiling. The values are build-time constants, so with
  // no DSN this whole block, and the SDK, is left out of the bundle.
  if (process.env.NEXT_PUBLIC_SENTRY_DSN && process.env.NEXT_PUBLIC_SENTRY_ENABLED !== "false") {
    const options = sentryOptions("client", {
      dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
      enabled: process.env.NEXT_PUBLIC_SENTRY_ENABLED,
      vercelEnv: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT,
      release: process.env.NEXT_PUBLIC_SENTRY_RELEASE || undefined,
    });
    if (options) Sentry.init(options);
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
