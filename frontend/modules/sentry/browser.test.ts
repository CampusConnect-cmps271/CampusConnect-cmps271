import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sdk = vi.hoisted(() => {
  let client: object | undefined;
  return {
    init: vi.fn(() => {
      client = {};
    }),
    getClient: vi.fn(() => client),
    reset: () => {
      client = undefined;
    },
    captureException: vi.fn(() => "event-id-1"),
    withScope: (callback: (scope: { setTag: (key: string, value: string) => void }) => unknown) => callback({ setTag: vi.fn() }),
    addBreadcrumb: vi.fn(),
  };
});
vi.mock("@sentry/nextjs", () => sdk);

const DSN = "https://publickey@o0.ingest.sentry.io/0";

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  sdk.reset();
});
afterEach(() => vi.unstubAllEnvs());

async function load() {
  return import("./browser");
}

describe("browser Sentry", () => {
  it("does nothing without a DSN", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
    const { captureClientError, startBrowserSentry } = await load();
    await expect(startBrowserSentry()).resolves.toBeNull();
    await expect(captureClientError(new Error("x"))).resolves.toBeUndefined();
    expect(sdk.init).not.toHaveBeenCalled();
  });

  it("does nothing when switched off", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", DSN);
    vi.stubEnv("NEXT_PUBLIC_SENTRY_ENABLED", "false");
    const { startBrowserSentry } = await load();
    await expect(startBrowserSentry()).resolves.toBeNull();
    expect(sdk.init).not.toHaveBeenCalled();
  });

  it("starts the SDK once with the scrubbing options, however many callers ask", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", DSN);
    vi.stubEnv("NEXT_PUBLIC_SENTRY_ENVIRONMENT", "preview");
    vi.stubEnv("NEXT_PUBLIC_SENTRY_RELEASE", "abc123");
    const { startBrowserSentry } = await load();
    await Promise.all([startBrowserSentry(), startBrowserSentry(), startBrowserSentry()]);
    expect(sdk.init).toHaveBeenCalledTimes(1);
    expect(sdk.init).toHaveBeenCalledWith(
      expect.objectContaining({ dsn: DSN, environment: "preview", release: "abc123", beforeSend: expect.any(Function) }),
    );
  });

  it("reports a boundary error and returns its event id for our log entry", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", DSN);
    const { captureClientError } = await load();
    await expect(captureClientError(new Error("render failed"), "digest-1")).resolves.toBe("event-id-1");
    expect(sdk.captureException).toHaveBeenCalledTimes(1);
  });
});
