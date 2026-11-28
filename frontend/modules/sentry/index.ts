/**
 * Public API of the Sentry module (SCRUM-317), server side. Import from
 * "@/modules/sentry".
 *
 * Note: this barrel re-exports server-only code, so a Client Component must
 * not import it. The browser set-up, the scrubbers and the test panel are in
 * "@/modules/sentry/client".
 */
export {
  captureServerError,
  flushSentry,
  handleSentryTestRequest,
  SentryTestError,
  sentryTestTriggersAvailable,
  withSentrySpan,
  type ServerErrorContext,
} from "./server";
export { SentryEventLink } from "./components/SentryEventLink";
export { SentryTestPanel } from "./components/SentryTestPanel";
export {
  DEFAULT_TRACES_SAMPLE_RATE,
  sentryEnabled,
  sentryEnvironment,
  sentryRelease,
  sentryTestTriggersEnabled,
  tracesSampleRate,
  type SentryEnvironment,
} from "./config";
