/**
 * Scrubs Sentry events, breadcrumbs and spans before they leave the app
 * (SCRUM-317). Runs as beforeSend, beforeBreadcrumb and beforeSendSpan in the
 * browser, server and edge set-ups.
 *
 * It applies the same rules as our logs (modules/logging/redact.ts: sensitive
 * keys dropped, emails masked, long strings truncated) and adds what a Sentry
 * payload needs: no cookies, headers, request bodies or query strings at all,
 * no JWTs or Supabase auth cookies in any text, and a user reduced to our
 * account id. dataCollection already stops the SDK collecting most of this;
 * this is the second line, for anything that reaches an event another way.
 */
import { isSensitiveKey, maskEmails, REDACTED } from "@/modules/logging/client";

type Dict = Record<string, unknown>;

const MAX_TEXT = 300;
const MAX_DEPTH = 6;

const JWT = /\beyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}/g;
// Supabase stores the session in sb-<ref>-auth-token cookies as "base64-…".
const SUPABASE_COOKIE = /\bsb-[a-z0-9]+-auth-token(?:\.\d+)?=[^;\s]*/gi;
const BASE64_SESSION = /\bbase64-[A-Za-z0-9+/=_-]{16,}/g;
const BEARER = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;
const SECRET_PAIR = /\b(password|passwd|pwd|token|secret|api[_-]?key|access_token|refresh_token)\s*[:=]\s*[^\s&,;"')]+/gi;
// A query string inside text, after a path or URL or at the very start: drop it.
const QUERY = /(^|[^\s?#"'`])\?[^\s#"'`]+/g;
// A value that is itself a URL or path: everything after "?" or "#" goes,
// even unencoded text with spaces in it.
const WHOLE_URL = /^(?:https?:\/\/|\/)[^\s?#]*[?#]/i;
// A value that is only a query string, with or without its "?": "?q=a&b=c", "q=a&b=c".
const BARE_QUERY = /^\s*(?:\?\S*|[\w.%+-]+=[^\s&]*(?:&[\w.%+-]+=[^\s&]*)+)\s*$/;
// An email written URL-encoded (name%40domain), as it appears in query strings.
const ENCODED_EMAIL = /([A-Za-z0-9._+-])[A-Za-z0-9._%+-]*%40([A-Za-z0-9.-]+\.[A-Za-z]{2,})/gi;

/** Text with tokens, auth cookies, secrets, emails and query strings removed, then truncated. */
export function scrubText(value: string): string {
  if (WHOLE_URL.test(value)) return scrubUrl(value);
  if (BARE_QUERY.test(value)) return REDACTED;
  const cleaned = maskEmails(
    value
      .replace(SUPABASE_COOKIE, `sb-auth-token=${REDACTED}`)
      .replace(BASE64_SESSION, REDACTED)
      .replace(JWT, REDACTED)
      .replace(BEARER, `Bearer ${REDACTED}`)
      .replace(SECRET_PAIR, (_match, key: string) => `${key}=${REDACTED}`)
      .replace(QUERY, "$1")
      .replace(ENCODED_EMAIL, "$1***%40$2"),
  );
  return cleaned.length > MAX_TEXT ? `${cleaned.slice(0, MAX_TEXT)}…[truncated]` : cleaned;
}

/** A URL or path without its query string or fragment. */
export function scrubUrl(value: string): string {
  return value.split(/[?#]/, 1)[0] ?? "";
}

/** Any value with sensitive keys dropped and every string scrubbed. */
export function scrubValue(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return scrubText(value);
  if (value === null || typeof value !== "object") return value;
  if (depth >= MAX_DEPTH) return "[depth limit]";
  if (Array.isArray(value)) return value.slice(0, 50).map((item) => scrubValue(item, depth + 1));
  const result: Dict = {};
  for (const [key, item] of Object.entries(value as Dict)) {
    if (isSensitiveKey(key)) continue;
    result[key] = scrubValue(item, depth + 1);
  }
  return result;
}

type Frame = { vars?: unknown; abs_path?: string; filename?: string };
type ExceptionValue = { value?: string; stacktrace?: { frames?: Frame[] } };
export type ScrubbableBreadcrumb = { category?: string; message?: string; data?: Dict; [key: string]: unknown };
export type ScrubbableEvent = {
  request?: { url?: string; method?: string; [key: string]: unknown };
  user?: { id?: string | number; [key: string]: unknown };
  extra?: Dict;
  contexts?: Dict;
  tags?: Dict;
  message?: string;
  logentry?: { message?: string; params?: unknown[] };
  exception?: { values?: ExceptionValue[] };
  breadcrumbs?: ScrubbableBreadcrumb[];
  transaction?: string;
  [key: string]: unknown;
};

/** A breadcrumb with URLs cut to their path, bodies and console arguments dropped, text scrubbed. */
export function scrubBreadcrumb<T extends ScrubbableBreadcrumb>(breadcrumb: T): T {
  const next = { ...breadcrumb };
  if (typeof next.message === "string") next.message = scrubText(next.message);
  const data = next.data;
  if (data) {
    if (next.category === "fetch" || next.category === "xhr" || next.category === "http") {
      next.data = {
        ...(typeof data.method === "string" ? { method: data.method } : {}),
        ...(typeof data.status_code === "number" ? { status_code: data.status_code } : {}),
        ...(typeof data.url === "string" ? { url: scrubUrl(data.url) } : {}),
      };
    } else if (next.category === "navigation") {
      next.data = {
        ...(typeof data.from === "string" ? { from: scrubUrl(data.from) } : {}),
        ...(typeof data.to === "string" ? { to: scrubUrl(data.to) } : {}),
      };
    } else if (next.category === "console") {
      // Logged arguments can be anything a student typed; keep only the scrubbed message.
      delete next.data;
    } else {
      next.data = scrubValue(data) as Dict;
    }
  }
  return next;
}

/** An error event with request data reduced to method and path, the user to an id, and all text scrubbed. */
export function scrubEvent<T extends ScrubbableEvent>(event: T): T {
  const next: ScrubbableEvent = { ...event };
  if (next.request) {
    next.request = {
      ...(typeof next.request.method === "string" ? { method: next.request.method } : {}),
      ...(typeof next.request.url === "string" ? { url: scrubUrl(next.request.url) } : {}),
    };
  }
  if (next.user) {
    next.user = next.user.id === undefined || next.user.id === "" ? undefined : { id: String(next.user.id) };
    if (!next.user) delete next.user;
  }
  if (next.extra) next.extra = scrubValue(next.extra) as Dict;
  if (next.contexts) next.contexts = scrubValue(next.contexts) as Dict;
  if (next.tags) next.tags = scrubValue(next.tags) as Dict;
  if (typeof next.message === "string") next.message = scrubText(next.message);
  if (next.logentry) {
    next.logentry = {
      ...(typeof next.logentry.message === "string" ? { message: scrubText(next.logentry.message) } : {}),
      ...(Array.isArray(next.logentry.params) ? { params: next.logentry.params.map((param) => scrubValue(param)) } : {}),
    };
  }
  if (next.exception?.values) {
    next.exception = {
      ...next.exception,
      values: next.exception.values.map((value) => ({
        ...value,
        ...(typeof value.value === "string" ? { value: scrubText(value.value) } : {}),
        ...(value.stacktrace?.frames
          ? {
              stacktrace: {
                ...value.stacktrace,
                frames: value.stacktrace.frames.map((frame) => {
                  // Local variables can hold anything a student typed.
                  const rest = { ...frame };
                  delete rest.vars;
                  return {
                    ...rest,
                    ...(rest.abs_path ? { abs_path: scrubUrl(rest.abs_path) } : {}),
                    ...(rest.filename ? { filename: scrubUrl(rest.filename) } : {}),
                  };
                }),
              },
            }
          : {}),
      })),
    };
  }
  if (next.breadcrumbs) next.breadcrumbs = next.breadcrumbs.map((breadcrumb) => scrubBreadcrumb(breadcrumb));
  if (typeof next.transaction === "string") next.transaction = scrubUrl(next.transaction);
  return next as T;
}

export type ScrubbableSpan = { name: string; attributes?: Dict; [key: string]: unknown };

/** A span with query strings gone from its name and URL attributes, query attributes dropped, text scrubbed. */
export function scrubSpan<T extends ScrubbableSpan>(span: T): T {
  const attributes: Dict = {};
  for (const [key, value] of Object.entries(span.attributes ?? {})) {
    if (isSensitiveKey(key) || /query/i.test(key)) continue;
    if (typeof value === "string") attributes[key] = /url|target|path|route/i.test(key) ? scrubUrl(value) : scrubText(value);
    else attributes[key] = value;
  }
  return { ...span, name: scrubText(span.name), attributes };
}
