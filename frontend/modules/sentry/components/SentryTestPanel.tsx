"use client";

import { useState } from "react";
import { ADMIN_PRIMARY, ADMIN_SECONDARY } from "@/components/AdminPageShell";
import { SENTRY_TEST_VALUES, sendClientTestError } from "../browser";

/**
 * Admin-only Sentry acceptance test (SCRUM-317), shown on /admin/health on
 * preview deployments (and production only with SENTRY_TEST_ENABLED=true).
 * Both buttons send fake sensitive values that the scrubber must remove.
 */
export function SentryTestPanel() {
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);

  async function sendClient() {
    setStatus("Sending the browser test error…");
    const eventId = await sendClientTestError();
    setStatus(eventId ? `Browser test error sent. Sentry event ${eventId}.` : "Sentry is not active in this browser build.");
  }

  async function sendServer() {
    setPending(true);
    setStatus("Sending the server test error…");
    try {
      const response = await fetch(`/api/monitoring/sentry-test${SENTRY_TEST_VALUES.query}&token=${SENTRY_TEST_VALUES.token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${SENTRY_TEST_VALUES.token}` },
        body: JSON.stringify(SENTRY_TEST_VALUES),
      });
      setStatus(
        response.status === 500
          ? "Server test error sent (the server answered 500, as expected). Find it in Sentry and in /admin/errors."
          : `The test route answered ${response.status}; test triggers are off here.`,
      );
    } catch {
      setStatus("The server test request failed to send. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-labelledby="sentry-test-heading" className="rounded-2xl border border-[var(--border)] bg-white p-5 shadow-[var(--shadow-sm)] sm:p-6">
      <h2 id="sentry-test-heading" className="text-lg font-bold text-[var(--ink)]">Sentry test</h2>
      <p className="mt-2 text-sm leading-6 text-[var(--ink-soft)]">
        Sends a tagged test error from this browser or from the server, with fake sensitive values that must not reach Sentry. Students never see this.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" onClick={sendClient} className={ADMIN_PRIMARY}>
          Send test error to Sentry
        </button>
        <button type="button" onClick={sendServer} disabled={pending} className={ADMIN_SECONDARY}>
          Send server test error
        </button>
      </div>
      <p role="status" aria-live="polite" className="mt-3 min-h-6 text-sm text-[var(--ink)]">
        {status}
      </p>
    </section>
  );
}
