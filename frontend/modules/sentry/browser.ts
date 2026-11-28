/**
 * Sentry in the browser, loaded after the page starts (SCRUM-317).
 *
 * The SDK (about 67 KB gzipped) is never in the JavaScript a page needs to
 * appear: it is fetched once, on demand, after hydration has begun, so pages
 * load as fast as without Sentry. The trade-off: an error in the first moment
 * of a page load, before the SDK arrives, reaches only our own logs
 * (instrumentation-client.ts and /admin/errors still catch it).
 *
 * The DSN checks are build-time constants (next.config.ts env), so a build
 * without a DSN ships none of this.
 */
import { sentryOptions } from "./options";

type SentryModule = typeof import("@sentry/nextjs");

let started: Promise<SentryModule | null> | undefined;

/**
 * Loads and starts the SDK once, and resolves to it; null when Sentry is off
 * or the SDK could not be loaded. Every caller shares the same start.
 */
export function startBrowserSentry(): Promise<SentryModule | null> {
  // Written out, not via a helper: the bundler can then see the constants and
  // leave the SDK chunk out of a build without a DSN.
  if (!process.env.NEXT_PUBLIC_SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_ENABLED === "false") return Promise.resolve(null);
  started ??= import("@sentry/nextjs")
    .then((Sentry) => {
      const options = sentryOptions("client", {
        dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
        enabled: process.env.NEXT_PUBLIC_SENTRY_ENABLED,
        vercelEnv: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT,
        release: process.env.NEXT_PUBLIC_SENTRY_RELEASE || undefined,
      });
      if (!options) return null;
      if (!Sentry.getClient()) Sentry.init(options);
      return Sentry;
    })
    .catch(() => null);
  return started;
}

/** How long an error boundary waits for Sentry before logging without its event id. */
const WAIT_MS = 3000;

/**
 * Reports an error a React error boundary caught (app/error.tsx,
 * global-error.tsx) and resolves to the Sentry event id for our own log
 * entry, or undefined if Sentry is off or not ready within a few seconds.
 */
export async function captureClientError(error: unknown, digest?: string): Promise<string | undefined> {
  if (!process.env.NEXT_PUBLIC_SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_ENABLED === "false") return undefined;
  const Sentry = await Promise.race([startBrowserSentry(), new Promise<null>((resolve) => setTimeout(() => resolve(null), WAIT_MS))]);
  if (!Sentry) return undefined;
  return Sentry.withScope((scope) => {
    // The digest is the code the error page shows; it also appears in our logs.
    if (digest) scope.setTag("digest", digest);
    return Sentry.captureException(error, { mechanism: { type: "auto.browser.error_boundary", handled: true } });
  });
}

/**
 * Fake values the admin test sends with both test errors. None is real; each
 * one checks a scrubbing rule, and none may appear in the Sentry event.
 */
export const SENTRY_TEST_VALUES = {
  email: "sentry.fake.student@mail.aub.edu",
  password: "FakePassw0rd!SCRUM317",
  body: "FAKE PRIVATE MESSAGE: meet me at Jafet at 5",
  token: "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJmYWtlLXNjcnVtMzE3In0.ZmFrZXNpZ25hdHVyZTMxNw",
  note: "copied header Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJmYWtlIjoxfQ.c2lnbmF0dXJl",
  query: "?q=FAKE+SEARCH+TEXT&email=sentry.fake.student%40mail.aub.edu",
} as const;

/** Sends the browser test error with the fake values, and resolves to its event id. */
export async function sendClientTestError(): Promise<string | undefined> {
  const Sentry = await startBrowserSentry();
  if (!Sentry) return undefined;
  const values = SENTRY_TEST_VALUES;
  Sentry.addBreadcrumb({
    category: "navigation",
    data: { from: `/admin/health${values.query}`, to: `/admin/health${values.query}` },
  });
  return Sentry.captureException(new Error(`CampusConnect Sentry client test error, sent by ${values.email}`), {
    tags: { sentry_test: "client" },
    extra: { test_payload: values },
  });
}
