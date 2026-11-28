import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const scope = { setTag: vi.fn(), setTags: vi.fn(), setExtra: vi.fn(), setContext: vi.fn(), setUser: vi.fn() };
  return {
    scope,
    getCurrentUserAndRole: vi.fn(),
    getClient: vi.fn(),
    captureException: vi.fn(() => "sentry-event-1"),
    flush: vi.fn(async () => true),
    after: vi.fn(),
  };
});

vi.mock("@/lib/auth/server", () => ({ getCurrentUserAndRole: mocks.getCurrentUserAndRole }));
vi.mock("next/server", () => ({ after: mocks.after }));
vi.mock("@sentry/nextjs", () => ({
  getClient: mocks.getClient,
  getIsolationScope: () => mocks.scope,
  withScope: (callback: (scope: typeof mocks.scope) => unknown) => callback(mocks.scope),
  captureException: mocks.captureException,
  flush: mocks.flush,
  startSpan: (_options: unknown, run: () => unknown) => run(),
}));

import { captureServerError, flushSentry, handleSentryTestRequest, SentryTestError, withSentrySpan } from "./server";

const DSN = "https://publickey@o0.ingest.sentry.io/0";
const admin = { user: { id: "admin-1" }, role: "administrator" };
const student = { user: { id: "student-1" }, role: "student" };

function post(body: unknown = { email: "sentry.fake.student@mail.aub.edu", password: "FakePassw0rd!" }) {
  return new Request("http://localhost/api/monitoring/sentry-test?token=fake", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", DSN);
  vi.stubEnv("SENTRY_ENABLED", "");
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("SENTRY_TEST_ENABLED", "");
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/monitoring/sentry-test", () => {
  it("throws a tagged test error for an administrator on preview", async () => {
    mocks.getCurrentUserAndRole.mockResolvedValue(admin);
    await expect(handleSentryTestRequest(post())).rejects.toBeInstanceOf(SentryTestError);
    expect(mocks.scope.setTag).toHaveBeenCalledWith("sentry_test", "server");
    expect(mocks.scope.setExtra).toHaveBeenCalledWith("test_payload", expect.objectContaining({ password: "FakePassw0rd!" }));
  });

  it.each([
    ["a student", () => mocks.getCurrentUserAndRole.mockResolvedValue(student)],
    ["a moderator", () => mocks.getCurrentUserAndRole.mockResolvedValue({ user: { id: "m" }, role: "moderator" })],
    ["a signed-out visitor", () => mocks.getCurrentUserAndRole.mockResolvedValue({ user: null, role: null })],
    ["an unverified account (the role lookup redirects)", () => mocks.getCurrentUserAndRole.mockRejectedValue(new Error("NEXT_REDIRECT"))],
  ])("returns 404 to %s", async (_who, arrange) => {
    arrange();
    const response = await handleSentryTestRequest(post());
    expect(response.status).toBe(404);
  });

  it("returns 404 to everyone when Sentry is not configured or switched off", async () => {
    mocks.getCurrentUserAndRole.mockResolvedValue(admin);
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
    expect((await handleSentryTestRequest(post())).status).toBe(404);
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", DSN);
    vi.stubEnv("SENTRY_ENABLED", "false");
    expect((await handleSentryTestRequest(post())).status).toBe(404);
    expect(mocks.getCurrentUserAndRole).not.toHaveBeenCalled();
  });

  it("returns 404 on production unless SENTRY_TEST_ENABLED=true", async () => {
    mocks.getCurrentUserAndRole.mockResolvedValue(admin);
    vi.stubEnv("VERCEL_ENV", "production");
    expect((await handleSentryTestRequest(post())).status).toBe(404);
    vi.stubEnv("SENTRY_TEST_ENABLED", "true");
    await expect(handleSentryTestRequest(post())).rejects.toBeInstanceOf(SentryTestError);
  });
});

describe("captureServerError", () => {
  const context = {
    method: "GET",
    path: "/planner/abc",
    route: "/(protected)/planner/[id]",
    routeType: "render",
    router: "App Router",
    renderSource: "react-server-components",
    digest: "123",
    userId: "student-1",
  };

  it("does nothing and returns undefined when Sentry is off", () => {
    mocks.getClient.mockReturnValue(undefined);
    expect(captureServerError(new Error("x"), context)).toBeUndefined();
    expect(mocks.captureException).not.toHaveBeenCalled();
  });

  it("tags route and digest, sets only the account id, and returns the event id for our log", () => {
    mocks.getClient.mockReturnValue({});
    expect(captureServerError(new Error("x"), context)).toBe("sentry-event-1");
    expect(mocks.scope.setTags).toHaveBeenCalledWith({
      route: "/(protected)/planner/[id]",
      route_type: "render",
      router: "App Router",
      render_source: "react-server-components",
      digest: "123",
    });
    expect(mocks.scope.setUser).toHaveBeenCalledWith({ id: "student-1" });
    expect(mocks.scope.setContext).toHaveBeenCalledWith("request", { method: "GET", path: "/planner/abc" });
  });
});

describe("withSentrySpan", () => {
  it("returns the operation's result", async () => {
    await expect(withSentrySpan("planner.plan_page", "function", async () => 42)).resolves.toBe(42);
  });

  it("sends the span after the response when Sentry is on, so a frozen Vercel function cannot lose it", async () => {
    mocks.getClient.mockReturnValue({});
    await withSentrySpan("courses.catalogue", "db.query", async () => "ok");
    expect(mocks.after).toHaveBeenCalledTimes(1);
    await (mocks.after.mock.calls[0][0] as () => Promise<void>)();
    expect(mocks.flush).toHaveBeenCalledWith(2000);
  });

  it("schedules nothing when Sentry is off", async () => {
    mocks.getClient.mockReturnValue(undefined);
    await withSentrySpan("courses.catalogue", "db.query", async () => "ok");
    expect(mocks.after).not.toHaveBeenCalled();
  });

  it("still runs the operation outside a request, where after() throws", async () => {
    mocks.getClient.mockReturnValue({});
    mocks.after.mockImplementationOnce(() => {
      throw new Error("after() called outside a request scope");
    });
    await expect(withSentrySpan("planner.plan_page", "function", async () => 7)).resolves.toBe(7);
  });
});

describe("flushSentry", () => {
  it("waits for queued events when Sentry is on, and does nothing when it is off", async () => {
    mocks.getClient.mockReturnValue({});
    await flushSentry(1500);
    expect(mocks.flush).toHaveBeenCalledWith(1500);
    mocks.flush.mockClear();
    mocks.getClient.mockReturnValue(undefined);
    await flushSentry();
    expect(mocks.flush).not.toHaveBeenCalled();
  });

  it("never throws, even if sending fails", async () => {
    mocks.getClient.mockReturnValue({});
    mocks.flush.mockRejectedValueOnce(new Error("network down"));
    await expect(flushSentry()).resolves.toBeUndefined();
  });
});
