import * as Sentry from "@sentry/nextjs";

/**
 * Reports an error a React error boundary caught (app/error.tsx,
 * global-error.tsx) and returns the Sentry event id for our own log entry.
 *
 * The DSN check is a build-time constant: with no DSN, the bundler drops this
 * call and the SDK with it, so a build without Sentry ships no Sentry code.
 */
export function captureClientError(error: unknown, digest?: string): string | undefined {
  if (!process.env.NEXT_PUBLIC_SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_ENABLED === "false") return undefined;
  if (!Sentry.getClient()) return undefined;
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

/** Sends the browser test error with the fake values, and returns its event id. */
export function sendClientTestError(): string | undefined {
  if (!process.env.NEXT_PUBLIC_SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_ENABLED === "false") return undefined;
  if (!Sentry.getClient()) return undefined;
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
