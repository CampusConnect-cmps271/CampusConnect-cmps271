// SCRUM-308: test-only, in-memory stand-in for the administrator and moderator
// journeys of admin.spec.ts: role lookups and changes (admin_list_users,
// admin_assign_role), account suspension (admin_list_accounts,
// admin_set_suspension, admin_lift_suspension, current_suspension) and the
// moderation queue (content_reports, moderation_queue,
// moderate_reported_content), for its own accounts only. The real rules,
// RLS and audit writes are tested on the migrations in tests/db
// (roles-permissions, moderation, suspension-visibility).
export const adminTestAccounts = {
  "admin-root@mail.aub.edu": "00000000-0000-4000-8000-0000000000d5",
  "admin-mod@mail.aub.edu": "00000000-0000-4000-8000-0000000000d6",
  "admin-sara@mail.aub.edu": "00000000-0000-4000-8000-0000000000d7",
  "admin-reporter@mail.aub.edu": "00000000-0000-4000-8000-0000000000d8",
};
const EMAIL = Object.fromEntries(Object.entries(adminTestAccounts).map(([email, id]) => [id, email]));
const ROOT = adminTestAccounts["admin-root@mail.aub.edu"];
const SARA = adminTestAccounts["admin-sara@mail.aub.edu"];

const INITIAL_ROLES = {
  [ROOT]: "administrator",
  [adminTestAccounts["admin-mod@mail.aub.edu"]]: "moderator",
  [SARA]: "student",
  [adminTestAccounts["admin-reporter@mail.aub.edu"]]: "student",
};
const POST = {
  id: "00000000-0000-4000-b000-000000000301",
  author_id: SARA,
  title: "Selling past exam answers",
  body: "DM me for the CMPS 202 final answers.",
  category: "General",
  status: "published",
  created_at: "2026-11-20T10:00:00Z",
  edited_at: null,
};

let roles = { ...INITIAL_ROLES };
/** user id -> { reason, suspended_until } while suspended. */
let suspensions = {};
let reports = [];
let post = { ...POST };

export const adminTestNames = {
  [ROOT]: "Ada Root",
  [adminTestAccounts["admin-mod@mail.aub.edu"]]: "Mo Derator",
  [SARA]: "Sara Haddad",
  [adminTestAccounts["admin-reporter@mail.aub.edu"]]: "Rami Reporter",
};

/** The fixture post, for the shared posts read, when the filters match it. RLS: removed posts stay readable (as "removed"). */
export function moderationPosts(params) {
  const matches = (key) => !params.has(key) || params.get(key) === `eq.${post[key]}`;
  return ["id", "author_id", "status"].every(matches) && params.has("id") ? [post] : [];
}

/** current_suspension for the signed-in account: what the login refuses on. */
export function suspensionOf(userId) {
  const found = suspensions[userId];
  return found ? [{ reason: found.reason, suspended_until: found.suspended_until }] : [];
}

async function readBody(request) {
  let raw = "";
  for await (const chunk of request) raw += chunk;
  return raw ? JSON.parse(raw) : {};
}

function send(response, status, body) {
  response.statusCode = status;
  response.setHeader("content-type", "application/json");
  return response.end(body === undefined ? "" : JSON.stringify(body));
}

const mine = (userId) => Boolean(userId && roles[userId]);

// Returns true when the request was handled here.
export async function handleAdmin(request, response, url, { sub: userId }) {
  const path = url.pathname;
  const method = request.method;

  if (path === "/test/admin/reset") {
    roles = { ...INITIAL_ROLES };
    suspensions = {};
    reports = [];
    post = { ...POST };
    return send(response, 200, {}), true;
  }
  if (!mine(userId)) return false;
  const role = roles[userId];
  const isAdmin = role === "administrator";
  const canModerate = isAdmin || role === "moderator";

  if (path === "/rest/v1/user_roles" && method === "GET") {
    const asked = url.searchParams.get("user_id")?.replace(/^eq\./, "") ?? userId;
    return send(response, 200, [{ role: roles[asked] ?? "student" }]), true;
  }

  if (path === "/rest/v1/rpc/admin_list_users" && method === "POST") {
    if (!isAdmin) return send(response, 403, { code: "42501", message: "Administrator role required" }), true;
    return send(
      response,
      200,
      Object.entries(roles).map(([id, current]) => ({ user_id: id, email: EMAIL[id], role: current, updated_at: "2026-11-01T00:00:00Z" })),
    ), true;
  }
  if (path === "/rest/v1/rpc/admin_assign_role" && method === "POST") {
    const { target_user_id: target, new_role: next } = await readBody(request);
    if (!isAdmin) return send(response, 403, { code: "42501", message: "Administrator role required" }), true;
    if (target === userId) return send(response, 400, { code: "22023", message: "Administrators cannot change their own role" }), true;
    if (!roles[target]) return send(response, 404, { code: "P0002", message: "No such user" }), true;
    roles[target] = next;
    return send(response, 200, null), true;
  }

  if (path === "/rest/v1/rpc/admin_list_accounts" && method === "POST") {
    if (!isAdmin) return send(response, 403, { code: "42501", message: "Administrator role required" }), true;
    return send(
      response,
      200,
      Object.entries(roles).map(([id, current]) => ({
        user_id: id,
        email: EMAIL[id],
        role: current,
        suspended: Boolean(suspensions[id]),
        suspension_reason: suspensions[id]?.reason ?? null,
        suspended_until: suspensions[id]?.suspended_until ?? null,
      })),
    ), true;
  }
  if (path === "/rest/v1/rpc/admin_set_suspension" && method === "POST") {
    const input = await readBody(request);
    if (!isAdmin) return send(response, 403, { code: "42501", message: "Administrator role required" }), true;
    if (input.target_user_id === userId) return send(response, 400, { code: "22023", message: "Administrators cannot suspend themselves" }), true;
    suspensions[input.target_user_id] = { reason: input.suspension_reason, suspended_until: input.suspension_until ?? null };
    return send(response, 200, null), true;
  }
  if (path === "/rest/v1/rpc/admin_lift_suspension" && method === "POST") {
    const input = await readBody(request);
    if (!isAdmin) return send(response, 403, { code: "42501", message: "Administrator role required" }), true;
    delete suspensions[input.target_user_id];
    return send(response, 200, null), true;
  }

  // A student reports the fixture post.
  if (path === "/rest/v1/content_reports" && method === "POST") {
    const input = await readBody(request);
    if (input.post_id !== post.id || post.status !== "published" || post.author_id === userId) {
      return send(response, 403, { code: "42501", message: "Content is unavailable" }), true;
    }
    if (reports.some((report) => report.reporter_id === userId && report.post_id === input.post_id)) {
      return send(response, 409, { code: "23505", message: "Duplicate" }), true;
    }
    reports.push({ ...input, reporter_id: userId, created_at: new Date().toISOString(), status: "open" });
    return send(response, 201, {}), true;
  }
  if (path === "/rest/v1/rpc/moderation_queue" && method === "POST") {
    if (!canModerate) return send(response, 403, { code: "42501", message: "Moderator role required" }), true;
    const open = reports.filter((report) => report.status === "open");
    if (open.length === 0) return send(response, 200, []), true;
    return send(response, 200, [
      {
        target_type: "post",
        target_id: post.id,
        post_id: post.id,
        course_code: null,
        author_id: post.author_id,
        report_count: open.length,
        reasons: [...new Set(open.map((report) => report.reason))],
        preview: `${post.title}\n${post.body}`,
        oldest_reported_at: open[0].created_at,
      },
    ]), true;
  }
  if (path === "/rest/v1/rpc/moderate_reported_content" && method === "POST") {
    const input = await readBody(request);
    if (!canModerate) return send(response, 403, { code: "42501", message: "Moderator role required" }), true;
    if (input.report_target_id !== post.id) return send(response, 404, { code: "P0002", message: "No open reports" }), true;
    if (input.decision === "remove") post.status = "removed";
    for (const report of reports) report.status = input.decision === "remove" ? "actioned" : "dismissed";
    return send(response, 200, null), true;
  }

  return false;
}
