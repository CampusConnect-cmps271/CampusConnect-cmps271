import { describe, expect, it } from "vitest";
import {
  sentryEnabled,
  sentryEnvironment,
  sentryEventUrl,
  sentryProjectId,
  sentryProjectUrl,
  sentryRelease,
  sentryTestTriggersEnabled,
  tracesSampleRate,
} from "./config";
import { DATA_COLLECTION, DENY_URLS, sentryOptions } from "./options";

const DSN = "https://publickey@o0.ingest.sentry.io/0";

describe("sentryEnabled", () => {
  it("is off without a DSN, so local, CI and tests run as before", () => {
    expect(sentryEnabled(undefined, undefined)).toBe(false);
    expect(sentryEnabled("", undefined)).toBe(false);
    expect(sentryEnabled("   ", "true")).toBe(false);
  });

  it("is on with a DSN unless SENTRY_ENABLED is false", () => {
    expect(sentryEnabled(DSN, undefined)).toBe(true);
    expect(sentryEnabled(DSN, "")).toBe(true);
    expect(sentryEnabled(DSN, "true")).toBe(true);
    expect(sentryEnabled(DSN, "false")).toBe(false);
    expect(sentryEnabled(DSN, " FALSE ")).toBe(false);
  });
});

describe("environment and release", () => {
  it("uses VERCEL_ENV, with anything else as development", () => {
    expect(sentryEnvironment("production")).toBe("production");
    expect(sentryEnvironment("preview")).toBe("preview");
    expect(sentryEnvironment("development")).toBe("development");
    expect(sentryEnvironment(undefined)).toBe("development");
    expect(sentryEnvironment("staging")).toBe("development");
  });

  it("names the release by the first commit SHA available, as app.start logs it", () => {
    expect(sentryRelease("abc123", "def456", "ghi789")).toBe("abc123");
    expect(sentryRelease(undefined, " def456 ", "ghi789")).toBe("def456");
    expect(sentryRelease("", "", "ghi789")).toBe("ghi789");
    expect(sentryRelease(undefined, undefined, undefined)).toBeUndefined();
  });
});

describe("tracesSampleRate", () => {
  it("defaults to 0.02 on production, 0.1 on preview and 0 in development", () => {
    expect(tracesSampleRate("production", undefined)).toBe(0.02);
    expect(tracesSampleRate("preview", undefined)).toBe(0.1);
    expect(tracesSampleRate("development", undefined)).toBe(0);
  });

  it("takes a valid SENTRY_TRACES_SAMPLE_RATE and ignores an invalid one", () => {
    expect(tracesSampleRate("production", "0.05")).toBe(0.05);
    expect(tracesSampleRate("production", "1")).toBe(1);
    expect(tracesSampleRate("production", "2")).toBe(0.02);
    expect(tracesSampleRate("production", "-1")).toBe(0.02);
    expect(tracesSampleRate("preview", "lots")).toBe(0.1);
  });
});

describe("Sentry links for the admin pages", () => {
  const id = "0123456789abcdef0123456789abcdef";

  const dsn = "https://publickey@o4512511308857344.ingest.us.sentry.io/4512511317639168";

  it("reads the numeric project id from the DSN", () => {
    expect(sentryProjectId(dsn)).toBe("4512511317639168");
    expect(sentryProjectId("not a url")).toBeNull();
    expect(sentryProjectId("https://key@o1.ingest.sentry.io/abc")).toBeNull();
    expect(sentryProjectId(undefined)).toBeNull();
  });

  it("builds the issue list and event search URLs from a valid org slug, the DSN and a 32-character hex event id", () => {
    expect(sentryProjectUrl("campusconnect-jn", dsn)).toBe("https://campusconnect-jn.sentry.io/issues/?project=4512511317639168");
    expect(sentryEventUrl("campusconnect-jn", dsn, id)).toBe(
      `https://campusconnect-jn.sentry.io/issues/?project=4512511317639168&query=${id}`,
    );
  });

  it("refuses missing or unsafe slugs and anything that is not an event id", () => {
    expect(sentryProjectUrl(undefined, dsn)).toBeNull();
    expect(sentryProjectUrl("evil.com/x", dsn)).toBeNull();
    expect(sentryProjectUrl("campusconnect-jn", undefined)).toBeNull();
    expect(sentryEventUrl("campusconnect-jn", dsn, "javascript:alert(1)")).toBeNull();
    expect(sentryEventUrl("campusconnect-jn", dsn, `${id}&x=1`)).toBeNull();
    expect(sentryEventUrl("campusconnect-jn", dsn, 42)).toBeNull();
  });
});

describe("sentryTestTriggersEnabled", () => {
  it("allows the admin test triggers on preview and development", () => {
    expect(sentryTestTriggersEnabled("preview", undefined)).toBe(true);
    expect(sentryTestTriggersEnabled("development", undefined)).toBe(true);
  });

  it("blocks them on production unless SENTRY_TEST_ENABLED=true", () => {
    expect(sentryTestTriggersEnabled("production", undefined)).toBe(false);
    expect(sentryTestTriggersEnabled("production", "yes")).toBe(false);
    expect(sentryTestTriggersEnabled("production", "true")).toBe(true);
  });
});

describe("sentryOptions", () => {
  const env = { dsn: DSN, enabled: undefined, vercelEnv: "preview", release: "abc123" };

  it("is null without a DSN or with SENTRY_ENABLED=false, so Sentry.init is never called", () => {
    expect(sentryOptions("server", { ...env, dsn: undefined })).toBeNull();
    expect(sentryOptions("client", { ...env, enabled: "false" })).toBeNull();
    expect(sentryOptions("edge", { ...env, dsn: "" })).toBeNull();
  });

  it("tags the environment and release, and leaves OpenTelemetry to our course tracing", () => {
    const server = sentryOptions("server", env);
    expect(server).toMatchObject({ dsn: DSN, environment: "preview", release: "abc123", tracesSampleRate: 0.1, enableOpenTelemetrySetup: false });
    expect(server?.initialScope).toEqual({ tags: { runtime: "server" } });
    expect(sentryOptions("server", { ...env, vercelEnv: "production" })?.tracesSampleRate).toBe(0.02);
  });

  it("collects nothing about the request or the student", () => {
    for (const runtime of ["client", "server", "edge"] as const) {
      expect(sentryOptions(runtime, env)?.dataCollection).toEqual(DATA_COLLECTION);
    }
    expect(DATA_COLLECTION).toMatchObject({
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      stackFrameVariables: false,
      genAI: { inputs: false, outputs: false },
    });
  });

  it("sends errors only from the browser: no tracing, Session Replay or profiling", () => {
    const client = sentryOptions("client", env);
    expect(client).not.toHaveProperty("tracesSampleRate");
    expect(client).not.toHaveProperty("replaysSessionSampleRate");
    expect(client).not.toHaveProperty("profileSessionSampleRate");
    expect(client?.integrations).toBeUndefined();
    expect(client?.denyUrls).toEqual(DENY_URLS);
    expect(DENY_URLS.some((pattern) => pattern.test("chrome-extension://abc/content.js"))).toBe(true);
  });

  it("scrubs events through beforeSend", () => {
    const client = sentryOptions("client", env);
    const event = client?.beforeSend?.(
      { type: undefined, message: "failed for lina.haddad@mail.aub.edu", request: { url: "/search?q=x", cookies: { a: "b" } } },
      {},
    );
    expect(event).toEqual({ type: undefined, message: "failed for l***@mail.aub.edu", request: { url: "/search" } });
  });
});
