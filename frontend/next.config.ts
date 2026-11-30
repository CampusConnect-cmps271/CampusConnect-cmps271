import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

/** The deployed commit, in the order our logs read it (instrumentation.ts). */
const release = [process.env.VERCEL_GIT_COMMIT_SHA, process.env.GIT_COMMIT_SHA, process.env.GITHUB_SHA]
  .find((value) => Boolean(value?.trim()))
  ?.trim();

const nextConfig: NextConfig = {
  // Lets the dev server hydrate pages opened at http://127.0.0.1:3000 too;
  // otherwise buttons that need JavaScript (Show password) do nothing there.
  allowedDevOrigins: ["127.0.0.1"],
  // A post's image reaches createPost as part of the request: at most 2 MB
  // after the browser shrinks it, plus the form's own bytes (default 1 MB).
  experimental: {
    serverActions: { bodySizeLimit: "3mb" },
  },
  // Build-time values for Sentry in the browser (SCRUM-317), which cannot read
  // server variables. Changing any of them needs a redeploy. The DSN is listed
  // too so an unset DSN becomes the constant "" rather than a runtime lookup:
  // that is what lets the bundler drop Sentry entirely from a build without it.
  env: {
    NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN ?? "",
    NEXT_PUBLIC_SENTRY_ENABLED: process.env.SENTRY_ENABLED ?? "",
    NEXT_PUBLIC_SENTRY_ENVIRONMENT: process.env.VERCEL_ENV ?? "",
    NEXT_PUBLIC_SENTRY_RELEASE: release ?? "",
  },
};

/**
 * Sentry's build step only when a DSN is configured, so local, CI and test
 * builds are exactly as before. Source maps upload only when SENTRY_AUTH_TOKEN,
 * SENTRY_ORG and SENTRY_PROJECT are set (on Vercel, never in GitHub Actions),
 * and the browser maps are deleted from the build output after upload, so
 * they are never served. See docs/SENTRY.md.
 */
const sentryBuild = Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN?.trim()) && process.env.SENTRY_ENABLED?.trim().toLowerCase() !== "false";

export default sentryBuild
  ? withSentryConfig(nextConfig, {
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT,
      authToken: process.env.SENTRY_AUTH_TOKEN,
      silent: !process.env.CI,
      telemetry: false,
      release: { name: release },
      sourcemaps: { deleteSourcemapsAfterUpload: true },
      // onRequestError already reports every server error; Sentry's own
      // build-time wrappers would report them twice.
      buildTimeInstrumentation: false,
      // No /sentry-tunnel route: v11 adds one on Vercel by default, a public
      // forwarder we did not ask for. Browser errors go to Sentry directly;
      // our own /api/log still records them when an ad-blocker stops Sentry.
      tunnelRoute: false,
    })
  : nextConfig;
