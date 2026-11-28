/**
 * Client-safe entry of the Sentry module: "@/modules/sentry/client".
 *
 * The Sentry.init options every runtime shares, the on/off and environment
 * rules, the scrubbers and the error-boundary reporter. Nothing here is
 * server-only, so the sentry.*.config.ts files and the browser set-up all
 * import from here. (The admin test panel is exported from "@/modules/sentry",
 * so start-up never loads UI code.)
 */
export {
  DEFAULT_TRACES_SAMPLE_RATE,
  sentryEnabled,
  sentryEnvironment,
  sentryEventUrl,
  sentryProjectId,
  sentryProjectUrl,
  sentryRelease,
  sentryTestTriggersEnabled,
  tracesSampleRate,
  type SentryEnvironment,
} from "./config";
export { DATA_COLLECTION, DENY_URLS, IGNORE_ERRORS, sentryOptions, type SentryEnvValues, type SentryRuntime } from "./options";
export { scrubBreadcrumb, scrubEvent, scrubSpan, scrubText, scrubUrl, scrubValue } from "./scrub";
export { captureClientError, SENTRY_TEST_VALUES, sendClientTestError, startBrowserSentry } from "./browser";
