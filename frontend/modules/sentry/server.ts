import "server-only";
import * as Sentry from "@sentry/nextjs";
import { after } from "next/server";
import { getCurrentUserAndRole } from "@/lib/auth/server";
import { sentryEnabled, sentryEnvironment, sentryTestTriggersEnabled } from "./config";

/** What onRequestError already knows about a failed request, minus anything a student typed. */
export type ServerErrorContext = {
  method: string;
  path: string;
  route: string;
  routeType: string;
  router: string;
  renderSource?: string;
  digest?: string;
  userId?: string | null;
};

/**
 * Sends an unexpected server error to Sentry and returns its event id, so the
 * matching app_logs entry can store it. Undefined when Sentry is off.
 *
 * The tags are the keys our logs already share with the error: route and,
 * for render errors, Next's digest (the code a student's error page shows).
 * The account id is set on this capture's own scope only, never globally.
 */
export function captureServerError(error: unknown, context: ServerErrorContext): string | undefined {
  if (!Sentry.getClient()) return undefined;
  return Sentry.withScope((scope) => {
    scope.setTags({
      route: context.route,
      route_type: context.routeType,
      router: context.router,
      ...(context.renderSource ? { render_source: context.renderSource } : {}),
      ...(context.digest ? { digest: context.digest } : {}),
    });
    scope.setContext("request", { method: context.method, path: context.path });
    if (context.userId) scope.setUser({ id: context.userId });
    return Sentry.captureException(error, {
      mechanism: { type: "auto.function.nextjs.on_request_error", handled: false },
    });
  });
}

/**
 * Sends queued Sentry events now. On Vercel a function is frozen once its
 * response is done, so anything still queued would be lost; Sentry's own
 * helpers flush the same way. Waits at most `timeoutMs`, never throws.
 */
export async function flushSentry(timeoutMs = 2000): Promise<void> {
  if (!Sentry.getClient()) return;
  await Sentry.flush(timeoutMs).catch(() => false);
}

/**
 * Runs a slow operation inside a Sentry span, so it shows up as a
 * transaction at the configured sample rate. Without Sentry it just runs.
 * The span is sent after the response, so it never delays the page.
 */
export function withSentrySpan<T>(name: string, op: string, run: () => T): T {
  if (Sentry.getClient()) {
    try {
      after(() => flushSentry());
    } catch {
      // Outside a request (tests, build) there is nothing to keep alive.
    }
  }
  return Sentry.startSpan({ name, op }, run);
}

/** The error the admin test route throws. Its name groups the test events into one issue. */
export class SentryTestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SentryTestError";
  }
}

function notFound(): Response {
  return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
}

/** True when Sentry is on and test triggers are allowed in this environment. */
export function sentryTestTriggersAvailable(): boolean {
  return (
    sentryEnabled(process.env.NEXT_PUBLIC_SENTRY_DSN, process.env.SENTRY_ENABLED) &&
    sentryTestTriggersEnabled(sentryEnvironment(process.env.VERCEL_ENV), process.env.SENTRY_TEST_ENABLED)
  );
}

/**
 * POST /api/monitoring/sentry-test (SCRUM-317 acceptance test).
 *
 * Throws a tagged SentryTestError for an administrator, so it travels the real
 * path: route handler -> onRequestError -> Sentry and app_logs. Everyone else,
 * and every request while triggers are off, gets a plain 404. The JSON body
 * (fake sensitive values) is attached to the request's scope so the event
 * proves they are scrubbed.
 */
export async function handleSentryTestRequest(request: Request): Promise<Response> {
  if (!sentryTestTriggersAvailable()) return notFound();

  let role: string | null = null;
  try {
    // Signed-out and unverified visitors throw or redirect here; both are a 404 for this route.
    ({ role } = await getCurrentUserAndRole());
  } catch {
    return notFound();
  }
  if (role !== "administrator") return notFound();

  const payload: unknown = await request.json().catch(() => ({}));
  const scope = Sentry.getIsolationScope();
  scope.setTag("sentry_test", "server");
  scope.setExtra("test_payload", payload);
  const email = typeof (payload as { email?: unknown })?.email === "string" ? (payload as { email: string }).email : "an administrator";
  throw new SentryTestError(`CampusConnect Sentry server test error, sent by ${email}`);
}
