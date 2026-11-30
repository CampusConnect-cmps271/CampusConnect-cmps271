/**
 * The Sentry.init options shared by the browser, server and edge set-ups
 * (SCRUM-317). Returns null when Sentry is not configured, so callers skip
 * Sentry.init entirely and the SDK does nothing.
 */
import type { BrowserOptions, EdgeOptions, NodeOptions } from "@sentry/nextjs";
import { sentryEnabled, sentryEnvironment, tracesSampleRate } from "./config";
import {
  scrubBreadcrumb,
  scrubEvent,
  scrubSpan,
  type ScrubbableBreadcrumb,
  type ScrubbableEvent,
  type ScrubbableSpan,
} from "./scrub";

export type SentryRuntime = "client" | "server" | "edge";

export type SentryEnvValues = {
  dsn: string | undefined;
  enabled: string | undefined;
  vercelEnv: string | undefined;
  release: string | undefined;
  tracesSampleRate?: string | undefined;
};

/**
 * Nothing about the request or the student is collected: no IP or user
 * details, cookies, headers, bodies, query strings, database queries, AI
 * inputs or stack-frame variables (SDK v11 collects all of these by default).
 */
export const DATA_COLLECTION = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  genAI: { inputs: false, outputs: false },
  mcp: { inputs: false, outputs: false },
  databaseQueryData: false,
  queues: false,
  stackFrameVariables: false,
} satisfies NonNullable<NodeOptions["dataCollection"]>;

/** Noise that is not a CampusConnect fault: aborted requests and navigations, a benign layout warning. */
export const IGNORE_ERRORS: Array<string | RegExp> = [
  /^AbortError\b/,
  "The operation was aborted",
  "The user aborted a request",
  "ResizeObserver loop",
  "NEXT_REDIRECT",
  "NEXT_NOT_FOUND",
];

/** Errors whose top frame is a browser extension's script. */
export const DENY_URLS: RegExp[] = [
  /^chrome-extension:\/\//i,
  /^moz-extension:\/\//i,
  /^safari(-web)?-extension:\/\//i,
  /^ms-browser-extension:\/\//i,
];

type Options = BrowserOptions & NodeOptions & EdgeOptions;

export function sentryOptions(runtime: "client", env: SentryEnvValues): BrowserOptions | null;
export function sentryOptions(runtime: "server", env: SentryEnvValues): NodeOptions | null;
export function sentryOptions(runtime: "edge", env: SentryEnvValues): EdgeOptions | null;
export function sentryOptions(runtime: SentryRuntime, env: SentryEnvValues): BrowserOptions | NodeOptions | EdgeOptions | null;
export function sentryOptions(runtime: SentryRuntime, env: SentryEnvValues): Partial<Options> | null {
  if (!sentryEnabled(env.dsn, env.enabled)) return null;
  const environment = sentryEnvironment(env.vercelEnv);

  const common = {
    dsn: env.dsn?.trim(),
    environment,
    ...(env.release ? { release: env.release } : {}),
    dataCollection: DATA_COLLECTION,
    ignoreErrors: IGNORE_ERRORS,
    initialScope: { tags: { runtime } },
    beforeSend: (event: Parameters<NonNullable<Options["beforeSend"]>>[0]) =>
      scrubEvent(event as unknown as ScrubbableEvent) as unknown as typeof event,
    beforeBreadcrumb: (breadcrumb: Parameters<NonNullable<Options["beforeBreadcrumb"]>>[0]) =>
      scrubBreadcrumb(breadcrumb as unknown as ScrubbableBreadcrumb) as unknown as typeof breadcrumb,
  };

  if (runtime === "client") {
    // No browser tracing, Session Replay or profiling: errors only from the browser.
    return { ...common, denyUrls: DENY_URLS };
  }

  return {
    ...common,
    // Our @vercel/otel course tracing stays the only OpenTelemetry provider.
    enableOpenTelemetrySetup: false,
    tracesSampleRate: tracesSampleRate(environment, env.tracesSampleRate),
    beforeSendSpan: (span: Parameters<NonNullable<Options["beforeSendSpan"]>>[0]) =>
      scrubSpan(span as unknown as ScrubbableSpan) as unknown as typeof span,
  };
}
