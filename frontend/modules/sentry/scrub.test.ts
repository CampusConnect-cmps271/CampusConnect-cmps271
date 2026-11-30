import { describe, expect, it } from "vitest";
import { scrubBreadcrumb, scrubEvent, scrubSpan, scrubText, scrubUrl } from "./scrub";

// Realistic shapes of what could reach Sentry. All values are fake.
const EMAIL = "lina.haddad@mail.aub.edu";
const JWT =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIwMDAwMDAwMC0wMDAwLTQwMDAtODAwMC0wMDAwMDAwMDAwMDEiLCJyb2xlIjoiYXV0aGVudGljYXRlZCJ9.c2lnbmF0dXJlLW5vdC1yZWFs";
const SUPABASE_COOKIE = `sb-udtdlctvckaaboycahuk-auth-token=base64-eyJhY2Nlc3NfdG9rZW4iOiJleUpoYkdjaU9pSklVekkxTmlKOS5mYWtlIn0`;
const PRIVATE_MESSAGE = "Hey, can you lend me your CMPS 271 notes? My number is 03 123 456";
const PASSWORD = "Sup3rSecret!2026";

function serialised(value: unknown): string {
  return JSON.stringify(value);
}

describe("scrubText", () => {
  it("masks emails, removes JWTs, Supabase cookies, bearer tokens and secrets", () => {
    const text = scrubText(
      `failed for ${EMAIL} with ${SUPABASE_COOKIE}; Authorization: Bearer ${JWT}; password=${PASSWORD} token: ${JWT}`,
    );
    expect(text).toContain("l***@mail.aub.edu");
    for (const secret of [EMAIL, JWT, "base64-eyJ", PASSWORD]) expect(text).not.toContain(secret);
  });

  it("drops query strings from URLs and paths inside text", () => {
    expect(scrubText("GET /search?q=library+quiet+room&email=a@b.co failed")).toBe("GET /search failed");
    // The token rule takes the fragment with it, which is the safe way round.
    expect(scrubText("see https://campus.example/home?token=abc#top")).toBe("see https://campus.example/home");
    // A value that is itself a path loses everything after "?", spaces and all.
    expect(scrubText("/search?q=can you lend me your notes")).toBe("/search");
  });

  it("removes a value that is only a query string, with or without its ?", () => {
    expect(scrubText("?q=FAKE+SEARCH+TEXT&email=sentry.fake.student%40mail.aub.edu")).toBe("[redacted]");
    expect(scrubText("q=FAKE+SEARCH+TEXT&email=sentry.fake.student%40mail.aub.edu")).toBe("[redacted]");
    expect(scrubText("?draft=hi")).toBe("[redacted]");
  });

  it("masks emails written URL-encoded, as they appear in query strings", () => {
    expect(scrubText("sent to lina.haddad%40mail.aub.edu")).toBe("sent to l***%40mail.aub.edu");
  });

  it("leaves ordinary text with = or ? alone", () => {
    expect(scrubText("Why did the plan fail? status=500")).toBe("Why did the plan fail? status=500");
  });

  it("truncates very long text", () => {
    expect(scrubText("x".repeat(1000)).length).toBeLessThan(320);
  });
});

describe("scrubUrl", () => {
  it("keeps the path and drops the query and fragment", () => {
    expect(scrubUrl("https://campus.example/messages/abc?draft=hi#end")).toBe("https://campus.example/messages/abc");
    expect(scrubUrl("/search?q=private")).toBe("/search");
  });
});

describe("scrubEvent", () => {
  const event = {
    event_id: "e1",
    message: `Could not send a message for ${EMAIL}`,
    request: {
      method: "POST",
      url: `https://campus.example/messages/c1?draft=${encodeURIComponent(PRIVATE_MESSAGE)}`,
      query_string: `draft=${PRIVATE_MESSAGE}`,
      cookies: { [SUPABASE_COOKIE.split("=")[0]]: SUPABASE_COOKIE.split("=")[1] },
      headers: { cookie: SUPABASE_COOKIE, authorization: `Bearer ${JWT}`, "user-agent": "Mozilla/5.0" },
      data: { body: PRIVATE_MESSAGE, password: PASSWORD },
    },
    user: { id: "00000000-0000-4000-8000-000000000001", email: EMAIL, username: "lina", ip_address: "203.0.113.7" },
    extra: { body: PRIVATE_MESSAGE, content: PRIVATE_MESSAGE, password: PASSWORD, accessToken: JWT, note: `copied ${JWT}`, count: 3 },
    contexts: { form: { email: EMAIL, password: PASSWORD, message_body: PRIVATE_MESSAGE } },
    tags: { route: "/messages/[id]", searched: `/search?q=${PRIVATE_MESSAGE}` },
    exception: {
      values: [
        {
          type: "Error",
          value: `Insert failed for ${EMAIL} (password=${PASSWORD})`,
          stacktrace: { frames: [{ filename: "app:///_next/static/chunks/a.js?dpl=x", vars: { body: PRIVATE_MESSAGE } }] },
        },
      ],
    },
    breadcrumbs: [
      { category: "fetch", data: { method: "POST", url: `/api/messages?body=${PRIVATE_MESSAGE}`, status_code: 500, request_body: PRIVATE_MESSAGE } },
      { category: "console", message: `typed: ${EMAIL}`, data: { arguments: [PRIVATE_MESSAGE] } },
    ],
    transaction: "/search?q=private",
  };

  const scrubbed = scrubEvent(event);
  const all = serialised(scrubbed);

  it("never contains the private message, password, JWT, cookie or email", () => {
    for (const secret of [PRIVATE_MESSAGE, PASSWORD, JWT, "base64-eyJ", EMAIL, "203.0.113.7", "03 123 456"]) {
      expect(all).not.toContain(secret);
    }
  });

  it("reduces the request to method and path, without cookies, headers, body or query", () => {
    expect(scrubbed.request).toEqual({ method: "POST", url: "https://campus.example/messages/c1" });
  });

  it("keeps only the account id on the user", () => {
    expect(scrubbed.user).toEqual({ id: "00000000-0000-4000-8000-000000000001" });
  });

  it("drops sensitive keys, keeps useful context, and strips stack-frame variables", () => {
    expect(scrubbed.extra).toEqual({ note: `copied [redacted]`, count: 3 });
    expect(scrubbed.contexts).toEqual({ form: { email: "l***@mail.aub.edu" } });
    expect(scrubbed.tags).toEqual({ route: "/messages/[id]", searched: "/search" });
    const frame = scrubbed.exception?.values?.[0]?.stacktrace?.frames?.[0];
    expect(frame).toEqual({ filename: "app:///_next/static/chunks/a.js" });
    expect(scrubbed.exception?.values?.[0]?.value).toBe("Insert failed for l***@mail.aub.edu (password=[redacted])");
  });

  it("keeps fetch breadcrumbs to method, status and path, and console breadcrumbs to the scrubbed message", () => {
    expect(scrubbed.breadcrumbs).toEqual([
      { category: "fetch", data: { method: "POST", status_code: 500, url: "/api/messages" } },
      { category: "console", message: "typed: l***@mail.aub.edu" },
    ]);
    expect(scrubbed.transaction).toBe("/search");
  });

  it("drops a user without an id", () => {
    expect(scrubEvent({ user: { email: EMAIL } }).user).toBeUndefined();
  });
});

describe("the admin test payload, as it reached Sentry on the Preview", () => {
  it("keeps nothing the test planted", () => {
    const payload = {
      email: "sentry.fake.student@mail.aub.edu",
      password: "FakePassw0rd!SCRUM317",
      body: "FAKE PRIVATE MESSAGE: meet me at Jafet at 5",
      token: "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJmYWtlLXNjcnVtMzE3In0.ZmFrZXNpZ25hdHVyZTMxNw",
      note: "copied header Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJmYWtlIjoxfQ.c2lnbmF0dXJl",
      query: "?q=FAKE+SEARCH+TEXT&email=sentry.fake.student%40mail.aub.edu",
    };
    const scrubbed = scrubEvent({ extra: { test_payload: payload } });
    const all = JSON.stringify(scrubbed);
    for (const planted of ["sentry.fake.student", "FakePassw0rd", "FAKE PRIVATE MESSAGE", "FAKE SEARCH TEXT", "FAKE+SEARCH+TEXT", "eyJ", "Bearer eyJ"]) {
      expect(all).not.toContain(planted);
    }
    expect(scrubbed.extra).toEqual({
      test_payload: { email: "s***@mail.aub.edu", note: "copied header Authorization: Bearer [redacted]", query: "[redacted]" },
    });
  });
});

describe("scrubBreadcrumb", () => {
  it("cuts navigation URLs to their path", () => {
    expect(scrubBreadcrumb({ category: "navigation", data: { from: "/search?q=secret", to: "/home?x=1" } }).data).toEqual({
      from: "/search",
      to: "/home",
    });
  });
});

describe("scrubSpan", () => {
  it("removes query strings from span names and URL attributes, and drops query and sensitive attributes", () => {
    const span = scrubSpan({
      name: "GET /search?q=private",
      attributes: {
        "url.full": "https://campus.example/search?q=private",
        "url.query": "q=private",
        "http.request.header.cookie": SUPABASE_COOKIE,
        "db.statement.body": PRIVATE_MESSAGE,
        "http.response.status_code": 200,
      },
    });
    expect(span).toEqual({
      name: "GET /search",
      attributes: { "url.full": "https://campus.example/search", "http.response.status_code": 200 },
    });
  });
});
