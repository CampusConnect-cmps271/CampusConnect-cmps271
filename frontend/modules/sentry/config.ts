/**
 * Sentry on/off, environment, release and sampling (SCRUM-317).
 *
 * Pure functions over environment values, so the browser, server and edge
 * set-ups and the tests all decide the same way. Off unless configured: with
 * no DSN, or with SENTRY_ENABLED=false, Sentry is never initialised.
 */

export type SentryEnvironment = "production" | "preview" | "development";

/** Trace sampling when SENTRY_TRACES_SAMPLE_RATE is not set. Errors are always sent. */
export const DEFAULT_TRACES_SAMPLE_RATE: Record<SentryEnvironment, number> = {
  production: 0.02,
  preview: 0.1,
  development: 0,
};

/** On only with a DSN, and not switched off by SENTRY_ENABLED=false. */
export function sentryEnabled(dsn: string | undefined, enabledFlag: string | undefined): boolean {
  return Boolean(dsn?.trim()) && enabledFlag?.trim().toLowerCase() !== "false";
}

/** VERCEL_ENV as Sentry's environment. A Vercel Preview deployment is our staging. */
export function sentryEnvironment(vercelEnv: string | undefined): SentryEnvironment {
  const value = vercelEnv?.trim();
  return value === "production" || value === "preview" ? value : "development";
}

/**
 * The deployed commit, in the same order instrumentation.ts logs it on
 * app.start, so a Sentry release and our app_logs name the same build.
 */
export function sentryRelease(...candidates: ReadonlyArray<string | undefined>): string | undefined {
  return candidates.find((value) => Boolean(value?.trim()))?.trim();
}

/** A rate from SENTRY_TRACES_SAMPLE_RATE (0 to 1), else the environment default. */
export function tracesSampleRate(environment: SentryEnvironment, override: string | undefined): number {
  const parsed = override?.trim() ? Number(override) : Number.NaN;
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 1 ? parsed : DEFAULT_TRACES_SAMPLE_RATE[environment];
}

const SLUG = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const EVENT_ID = /^[0-9a-f]{32}$/;

/** The numeric project id at the end of a DSN (https://key@o1.ingest.sentry.io/<id>), else null. */
export function sentryProjectId(dsn: string | undefined): string | null {
  try {
    const id = new URL(dsn?.trim() ?? "").pathname.replace(/^\/+|\/+$/g, "");
    return /^\d{1,20}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

/** Our project's issue list in Sentry, for the admin navigation; null unless the org slug and DSN are valid. */
export function sentryProjectUrl(org: string | undefined, dsn: string | undefined): string | null {
  const slug = org?.trim(), id = sentryProjectId(dsn);
  return slug && id && SLUG.test(slug) ? `https://${slug}.sentry.io/issues/?project=${id}` : null;
}

/**
 * One Sentry event, for an /admin/errors entry that stored its event id: the
 * issue search with the event id, which Sentry opens as that event. Null for
 * anything that is not a 32-character hex id.
 */
export function sentryEventUrl(org: string | undefined, dsn: string | undefined, eventId: unknown): string | null {
  const base = sentryProjectUrl(org, dsn);
  return base && typeof eventId === "string" && EVENT_ID.test(eventId) ? `${base}&query=${eventId}` : null;
}

/** The admin test triggers work on preview and development, and on production only with SENTRY_TEST_ENABLED=true. */
export function sentryTestTriggersEnabled(environment: SentryEnvironment, testFlag: string | undefined): boolean {
  return environment !== "production" || testFlag?.trim().toLowerCase() === "true";
}
