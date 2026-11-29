import { randomUUID } from "node:crypto";
import { notifyMessage, readMessageNotifications, resetNotifications } from "./mock-notifications.mjs";

// Test-only, in-memory stand-in for the SP2-36 messaging tables and
// functions. It mimics just enough of PostgREST, and of the RLS rules, for
// the app's Supabase client; Realtime is not modelled (no WebSocket).
const conversations = [];
const reads = [];
const messages = [];
// SCRUM-304: students whose next send or read-marking fails once, to test the retry.
const failNext = { send: new Set(), read: new Set() };
// Students whose mark-reads fail until /test/messaging/fail-clear. The view
// retries a failed read by itself (tab shown again, list re-rendered), which
// would use up a one-shot failure before a test could see the alert.
const failReadsUntilCleared = new Set();

async function readBody(request) {
  let raw = "";
  for await (const chunk of request) raw += chunk;
  return raw ? JSON.parse(raw) : {};
}

function send(response, status, body) {
  response.statusCode = status;
  return response.end(body === undefined ? "" : JSON.stringify(body));
}

const eq = (params, column) => params.get(column)?.replace(/^eq\./, "");
const isParticipant = (conversation, userId) =>
  conversation.student_a === userId || conversation.student_b === userId;
const participantOf = (conversationId, userId) =>
  conversations.find((row) => row.id === conversationId && isParticipant(row, userId));

/** The other student's messages since the caller's read marker, as list_my_conversations counts them. */
function unreadCountFor(conversationId, userId) {
  const read = reads.find(
    (row) => row.conversation_id === conversationId && row.user_id === userId,
  );
  return messages.filter(
    (message) =>
      message.conversation_id === conversationId &&
      message.sender_id !== userId &&
      message.created_at > (read?.last_read_at ?? ""),
  ).length;
}

const unreadFor = (conversationId, userId) => unreadCountFor(conversationId, userId) > 0;

export function unreadConversationCount(userId) {
  return conversations.filter((row) => isParticipant(row, userId) && unreadFor(row.id, userId)).length;
}

// Returns true when the request was handled here. `userId` is the caller's
// verified id; `profileName(id)` is the profile's name, or null when none.
export async function handleMessaging(request, response, url, { userId, profileName }) {
  const path = url.pathname;
  const params = url.searchParams;

  if (path === "/test/messaging/reset") {
    // ?ids=a,b limits the reset to those students, so specs running in
    // parallel keep each other's conversations.
    const ids = params.get("ids")?.split(",") ?? null;
    const doomed = new Set(
      conversations
        .filter((row) => !ids || ids.includes(row.student_a) || ids.includes(row.student_b))
        .map((row) => row.id),
    );
    for (const rows of [conversations, reads, messages]) {
      for (let i = rows.length - 1; i >= 0; i--) {
        if (doomed.has(rows[i].id) || doomed.has(rows[i].conversation_id)) rows.splice(i, 1);
      }
    }
    resetNotifications(ids);
    return send(response, 200, {}), true;
  }

  // ?user=<id>&what=send|read: that student's next send or read-marking fails once (500).
  if (path === "/test/messaging/fail-next" && request.method === "POST") {
    if (params.get("what") === "read" && params.get("until") === "cleared") failReadsUntilCleared.add(params.get("user"));
    else failNext[params.get("what") === "read" ? "read" : "send"].add(params.get("user"));
    return send(response, 200, {}), true;
  }

  if (path === "/test/messaging/fail-clear" && request.method === "POST") {
    failReadsUntilCleared.delete(params.get("user"));
    return send(response, 200, {}), true;
  }

  if (path === "/rest/v1/rpc/start_conversation" && request.method === "POST") {
    const { other_user: other } = await readBody(request);
    if (!userId) return send(response, 401, { code: "42501", message: "Sign in" }), true;
    if (other === userId) return send(response, 400, { code: "22023", message: "Yourself" }), true;
    if (!profileName(other)) return send(response, 400, { code: "P0002", message: "No student" }), true;

    const [a, b] = [userId, other].sort();
    let conversation = conversations.find((row) => row.student_a === a && row.student_b === b);
    if (!conversation) {
      const now = new Date().toISOString();
      conversation = { id: randomUUID(), student_a: a, student_b: b, created_at: now, last_message_at: null };
      conversations.push(conversation);
      reads.push(
        { conversation_id: conversation.id, user_id: a, last_read_at: now },
        { conversation_id: conversation.id, user_id: b, last_read_at: now },
      );
    }
    return send(response, 200, conversation.id), true;
  }

  if (path === "/rest/v1/rpc/list_my_conversations" && request.method === "POST") {
    const rows = conversations
      .filter((row) => isParticipant(row, userId) && row.last_message_at)
      .sort((x, y) => y.last_message_at.localeCompare(x.last_message_at))
      .map((row) => {
        const otherId = row.student_a === userId ? row.student_b : row.student_a;
        const last = messages.filter((m) => m.conversation_id === row.id).at(-1);
        return {
          conversation_id: row.id,
          other_user_id: otherId,
          other_user_name: profileName(otherId),
          last_message_preview: last.body.replace(/\s+/g, " ").trim().slice(0, 100),
          last_message_at: row.last_message_at,
          unread: unreadFor(row.id, userId),
          unread_count: unreadCountFor(row.id, userId),
        };
      });
    return send(response, 200, rows), true;
  }

  if (path === "/rest/v1/rpc/count_my_unread_conversations" && request.method === "POST") {
    const count = unreadConversationCount(userId);
    return send(response, 200, count), true;
  }

  if (path === "/rest/v1/conversations" && request.method === "GET") {
    const rows = conversations.filter(
      (row) => row.id === eq(params, "id") && isParticipant(row, userId),
    );
    return send(response, 200, rows), true;
  }

  if (path === "/rest/v1/conversation_reads" && request.method === "GET") {
    const rows = reads
      .filter(
        (row) =>
          row.conversation_id === eq(params, "conversation_id") &&
          row.user_id === eq(params, "user_id") &&
          row.user_id === userId,
      )
      .map(({ last_read_at }) => ({ last_read_at }));
    return send(response, 200, rows), true;
  }

  if (path === "/rest/v1/conversation_reads" && request.method === "PATCH") {
    const { last_read_at: readAt } = await readBody(request);
    if (failReadsUntilCleared.has(userId) || failNext.read.delete(userId)) {
      return send(response, 500, { code: "XX000", message: "test failure" }), true;
    }
    const notBefore = params.get("last_read_at")?.replace(/^lt\./, "");
    for (const row of reads) {
      if (
        row.conversation_id === eq(params, "conversation_id") &&
        row.user_id === eq(params, "user_id") &&
        row.user_id === userId &&
        (!notBefore || row.last_read_at < notBefore)
      ) {
        row.last_read_at = readAt;
        readMessageNotifications(userId, row.conversation_id, readAt);
      }
    }
    return send(response, 204), true;
  }

  if (path === "/rest/v1/messages" && request.method === "GET") {
    const conversationId = eq(params, "conversation_id");
    const limit = Number(params.get("limit") ?? 1000);
    const rows = participantOf(conversationId, userId)
      ? messages.filter((m) => m.conversation_id === conversationId).slice().reverse().slice(0, limit)
      : [];
    return send(response, 200, rows), true;
  }

  if (path === "/rest/v1/messages" && request.method === "POST") {
    const row = await readBody(request);
    if (failNext.send.delete(userId)) return send(response, 500, { code: "XX000", message: "test failure" }), true;
    if (row.sender_id !== userId || !participantOf(row.conversation_id, userId)) {
      return send(response, 403, { code: "42501", message: "new row violates row-level security policy" }), true;
    }
    if (!/\S/.test(row.body ?? "") || row.body.length > 2000) {
      return send(response, 400, { code: "23514", message: "messages_body_length" }), true;
    }

    const saved = {
      id: randomUUID(),
      conversation_id: row.conversation_id,
      sender_id: userId,
      body: row.body,
      created_at: new Date().toISOString(),
    };
    messages.push(saved);
    const conversation = conversations.find((c) => c.id === saved.conversation_id);
    conversation.last_message_at = saved.created_at;
    const recipient = conversation.student_a === userId ? conversation.student_b : conversation.student_a;
    notifyMessage(recipient, userId, conversation.id, saved.created_at);

    const wantsObject = String(request.headers.accept ?? "").includes("vnd.pgrst.object");
    return send(response, 201, wantsObject ? saved : [saved]), true;
  }

  return false;
}
