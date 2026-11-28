// Sentry for the Edge runtime (SCRUM-317). Loaded by instrumentation.ts
// register(). Nothing runs on Edge today; this keeps Edge errors covered if
// anything moves there. Same on/off rules as the server; see docs/SENTRY.md.
import * as Sentry from "@sentry/nextjs";
import { sentryOptions, sentryRelease } from "@/modules/sentry/client";

const options = sentryOptions("edge", {
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  enabled: process.env.SENTRY_ENABLED,
  vercelEnv: process.env.VERCEL_ENV,
  release: sentryRelease(process.env.VERCEL_GIT_COMMIT_SHA, process.env.GIT_COMMIT_SHA, process.env.GITHUB_SHA),
  tracesSampleRate: process.env.SENTRY_TRACES_SAMPLE_RATE,
});

if (options) Sentry.init(options);
