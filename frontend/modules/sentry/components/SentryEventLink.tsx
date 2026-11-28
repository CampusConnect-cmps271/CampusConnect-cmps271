import { sentryEnabled, sentryEventUrl } from "../config";

/**
 * "Open in Sentry" for an /admin/errors entry that stored a Sentry event id
 * (SCRUM-317). Renders nothing for entries without one, or when Sentry is off.
 * Only a 32-character hex id ever becomes part of the link.
 */
export function SentryEventLink({ eventId }: { eventId: unknown }) {
  const href = sentryEnabled(process.env.NEXT_PUBLIC_SENTRY_DSN, process.env.SENTRY_ENABLED)
    ? sentryEventUrl(process.env.SENTRY_ORG, process.env.NEXT_PUBLIC_SENTRY_DSN, eventId)
    : null;
  if (!href) return null;

  return (
    <div>
      <dt className="font-semibold text-[var(--ink-soft)]">Sentry</dt>
      <dd>
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center font-semibold text-[var(--maroon)] underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)]"
        >
          Open this event in Sentry<span className="sr-only"> (opens in a new tab)</span>
        </a>
      </dd>
    </div>
  );
}
