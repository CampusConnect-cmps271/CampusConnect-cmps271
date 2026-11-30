import { handleSentryTestRequest } from "@/modules/sentry";

// SCRUM-317 acceptance test: an administrator's POST throws a tagged test
// error (Preview only, unless SENTRY_TEST_ENABLED=true). Everyone else gets 404.
export const dynamic = "force-dynamic";

export const POST = handleSentryTestRequest;

export function GET(): Response {
  return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
}
