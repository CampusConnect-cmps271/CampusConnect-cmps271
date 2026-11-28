import { trackApiRequest, log } from "@/modules/logging";
import { withSentrySpan } from "@/modules/sentry";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { apiError } from "@/lib/api";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/modules/auth";
import {
  answerQuestion,
  createRateLimiter,
  embedQuerySafely,
  EmbeddingError,
  getConfiguredProvider,
  getConfiguredQueryEmbedder,
  isPersonalQuestion,
  loadStudentContext,
  ProviderError,
  QUESTION_MAX_LENGTH,
  questionSchema,
  retrieveEvidence,
  searchTerms,
  type QueryEmbedder,
} from "@/modules/campus-assistant";

/**
 * Authenticated question answering for the campus assistant (SP3-41).
 *
 * The provider key is read here, on the server, and never reaches the browser.
 * Logs carry the question's length and the outcome, never its text, and for a
 * personal question (SCRUM-255) only how many private parts were attached, never
 * what the student's plan, events or posts say.
 */

/** A question, plus up to three earlier turns of at most 1,100 characters each, with room for Arabic and JSON framing. */
const MAX_BODY_BYTES = 16 * 1024;
const RATE_LIMIT = 10;
const RATE_WINDOW_MS = 60_000;
const checkRate = createRateLimiter(RATE_LIMIT, RATE_WINDOW_MS);

/**
 * The embedder that lets search find text by meaning, or null when it cannot be
 * built; search then uses keywords alone, as it did before embeddings. Never
 * stands between a student and an answer.
 */
function embedderFor(userId: string): QueryEmbedder | null {
  try {
    return getConfiguredQueryEmbedder();
  } catch (error) {
    log.warn("campus_assistant.embedding_unavailable", { kind: error instanceof EmbeddingError ? error.kind : "unknown" }, { userId });
    return null;
  }
}

async function trackedPOST(request: NextRequest): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return apiError(401, "UNAUTHENTICATED", "Sign in first.");

  // Browsers label cross-site requests; refuse those, as /api/log does.
  const site = request.headers.get("sec-fetch-site");
  if (site !== null && site !== "same-origin" && site !== "none") {
    return apiError(403, "FORBIDDEN", "This request is not allowed.");
  }

  const retryAfter = checkRate(user.id);
  if (retryAfter > 0) {
    log.warn("campus_assistant.rate_limited", {}, { userId: user.id });
    const response = apiError(429, "RATE_LIMITED", "Too many questions. Please wait a moment and try again.");
    response.headers.set("Retry-After", String(retryAfter));
    return response;
  }

  // The declared length is checked first so an oversized body is not read at all.
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    return apiError(413, "TOO_LARGE", "The question is too long.");
  }
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return apiError(413, "TOO_LARGE", "The question is too long.");

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return apiError(400, "INVALID_JSON", "Request body must be a JSON object.");
  }
  const parsed = questionSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(400, "VALIDATION_FAILED", `Ask a question of 3 to ${QUESTION_MAX_LENGTH} characters.`);
  }
  const { question, history } = parsed.data;

  try {
    const provider = getConfiguredProvider();
    const supabase = await createClient();
    const embedder = embedderFor(user.id);
    let privateParts = 0;
    // Embedded per searched text: a vague follow-up is searched together with the
    // previous question, and the meaning search must see the same words.
    const retrieve = async (text: string) => {
      // Nothing to search for (only filler words): no reason to spend an embedding call.
      if (searchTerms(text).length === 0) return [];
      const embedding = embedder ? await embedQuerySafely(embedder, text) : null;
      if (embedder && !embedding) log.warn("campus_assistant.embedding_unavailable", { kind: "failed" }, { userId: user.id });
      const evidence = await retrieveEvidence(supabase, text, embedding);

      // The student's own plan, saved events and posts are read, and sent to the
      // model, only for a question about themselves: a question about library
      // hours never carries their timetable. Read with their own session, so it
      // is theirs alone; a part that can't be read just leaves the answer less personal.
      if (!isPersonalQuestion(text)) return evidence;
      const context = await loadStudentContext(supabase, user.id);
      if (context.failed.length > 0) {
        log.warn("campus_assistant.context_unavailable", { sections: context.failed }, { userId: user.id });
      }
      privateParts = context.chunks.length;
      return [...evidence, ...context.chunks];
    };
    const result = await answerQuestion(question, retrieve, provider, history);

    log.info(
      "campus_assistant.answered",
      {
        question_length: question.length,
        citations: result.citations.length,
        insufficient: result.insufficient_evidence,
        private_parts: privateParts,
      },
      { userId: user.id },
    );
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const kind = error instanceof ProviderError ? error.kind : "retrieval_failed";
    log.error("campus_assistant.failed", { kind, question_length: question.length }, { userId: user.id });

    if (kind === "timeout") return apiError(504, "ASSISTANT_TIMEOUT", "The assistant took too long. Please try again.");
    return apiError(503, "ASSISTANT_UNAVAILABLE", "The assistant is unavailable right now. Please try again later.");
  }
}

export const POST = trackApiRequest("/api/campus-assistant", "POST", (request: NextRequest) =>
  withSentrySpan("campus-assistant.answer", "http.server", () => trackedPOST(request)),
);
