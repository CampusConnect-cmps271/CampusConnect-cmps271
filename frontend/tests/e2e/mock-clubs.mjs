const REP_ID = "00000000-0000-4000-8000-000000000201";
const ADMIN_ID = "00000000-0000-4000-8000-000000000202";
const ROBOTICS_ID = "20000000-0000-4000-8000-000000000001";
// SCRUM-308: a student who joins and leaves clubs.
const JOINER_ID = "00000000-0000-4000-8000-000000000203";

export const clubFixtures = [
  { id: ROBOTICS_ID, slug: "robotics-club", name: "Robotics Club", description: "Students building robots, sharing engineering skills, and competing together.", category: "Technology", public_email: "robotics@example.edu", public_website: "https://example.edu/robotics", verification_status: "verified", verification_reason: null },
  { id: "20000000-0000-4000-8000-000000000002", slug: "debate-society", name: "Debate Society", description: "Practice public speaking and discuss important questions with fellow students.", category: "Academic", public_email: null, public_website: null, verification_status: "pending", verification_reason: null },
  ...Array.from({ length: 9 }, (_, index) => ({ id: `20000000-0000-4000-8000-${String(index + 3).padStart(12, "0")}`, slug: `campus-club-${index + 3}`, name: `Campus Club ${index + 3}`, description: "A synthetic campus organization used only by browser tests.", category: index % 2 ? "Service" : "Culture", public_email: null, public_website: null, verification_status: index === 0 ? "rejected" : "pending", verification_reason: index === 0 ? "Missing documentation" : null })),
];

let announcements = [{ id: "30000000-0000-4000-8000-000000000001", club_id: ROBOTICS_ID, author_id: REP_ID, title: "Robotics workshop", body: "Bring your laptop and join our robotics workshop next Wednesday.", status: "published", published_at: "2026-10-24T10:00:00Z", created_at: "2026-10-24T10:00:00Z", updated_at: "2026-10-24T10:00:00Z" }];

/** SCRUM-308: memberships students made themselves: { club_id, user_id, role: "member" }. */
let joined = [];

/** Forgets the clubs these accounts joined, for /test/reset. */
export function resetClubsFor(ids) {
  joined = joined.filter((row) => !ids.includes(row.user_id));
}

function json(response, value, status = 200) { response.statusCode = status; response.end(JSON.stringify(value)); return true; }
function eq(url, key) { const value = url.searchParams.get(key); return value?.startsWith("eq.") ? value.slice(3) : null; }
function parseBody(request) { return new Promise((resolve) => { let raw = ""; request.on("data", (chunk) => raw += chunk); request.on("end", () => resolve(raw ? JSON.parse(raw) : {})); }); }
function selected(row, select) {
  if (!select || select === "*") return row;
  return Object.fromEntries(select.split(",").filter((key) => key in row).map((key) => [key, row[key]]));
}

export async function handleClubs(request, response, url, claims) {
  if (url.pathname === "/rest/v1/clubs" && request.method === "GET") {
    let rows = [...clubFixtures];
    const slug = eq(url, "slug"); if (slug) rows = rows.filter((club) => club.slug === slug);
    const category = eq(url, "category"); if (category) rows = rows.filter((club) => club.category === category);
    if (url.searchParams.get("verification_status") === "eq.pending") rows = rows.filter((club) => club.verification_status === "pending");
    const or = url.searchParams.get("or");
    if (or) { const term = or.match(/name\.ilike\.%(.+?)%/)?.[1]?.replaceAll("\\", "")?.toLowerCase() ?? ""; rows = rows.filter((club) => `${club.name} ${club.description}`.toLowerCase().includes(term)); }
    rows.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
    const total = rows.length, offset = Number(url.searchParams.get("offset") ?? 0), limit = Number(url.searchParams.get("limit") ?? 1000);
    rows = rows.slice(offset, offset + limit);
    response.setHeader("Content-Range", total ? `${offset}-${offset + rows.length - 1}/${total}` : "*/0");
    return json(response, rows.map((row) => selected(row, url.searchParams.get("select"))));
  }
  if (url.pathname === "/rest/v1/club_memberships" && request.method === "GET") {
    const clubId = eq(url, "club_id"), userId = eq(url, "user_id");
    const rows = claims.sub === REP_ID && clubId === ROBOTICS_ID && userId === REP_ID ? [{ club_id: ROBOTICS_ID, user_id: REP_ID, role: "representative" }] : [];
    // RLS: a student reads only their own memberships.
    rows.push(...joined.filter((row) => row.user_id === claims.sub && (!clubId || row.club_id === clubId) && (!userId || row.user_id === userId)));
    const wantsObject = String(request.headers.accept ?? "").includes("vnd.pgrst.object");
    return json(response, wantsObject ? (rows[0] ?? null) : rows);
  }
  // SCRUM-308: joining (own row, as a member, verified clubs only) and leaving (own member row).
  if (url.pathname === "/rest/v1/club_memberships" && request.method === "POST") {
    const body = await parseBody(request);
    const club = clubFixtures.find((candidate) => candidate.id === body.club_id);
    if (body.user_id !== claims.sub || body.role !== "member" || club?.verification_status !== "verified") return json(response, { code: "42501", message: "new row violates row-level security policy" }, 403);
    if (body.user_id === REP_ID || joined.some((row) => row.club_id === body.club_id && row.user_id === body.user_id)) return json(response, { code: "23505", message: "duplicate key" }, 409);
    joined.push({ club_id: body.club_id, user_id: body.user_id, role: "member" });
    return json(response, [], 201);
  }
  if (url.pathname === "/rest/v1/club_memberships" && request.method === "DELETE") {
    const clubId = eq(url, "club_id"), userId = eq(url, "user_id");
    joined = joined.filter((row) => !(row.user_id === claims.sub && row.club_id === clubId && row.user_id === userId && eq(url, "role") === "member"));
    response.statusCode = 204; response.end(); return true;
  }
  if (url.pathname === "/rest/v1/club_announcements" && request.method === "GET") {
    let rows = announcements.filter((item) => (!eq(url, "club_id") || item.club_id === eq(url, "club_id")) && (!eq(url, "id") || item.id === eq(url, "id")));
    // SCRUM-304: the notifications ask for several by id, with their club.
    const ids = url.searchParams.get("id")?.match(/^in\.\((.*)\)$/)?.[1]?.split(",").map((id) => id.replaceAll('"', ""));
    if (ids) rows = rows.filter((item) => ids.includes(item.id));
    if (eq(url, "status")) rows = rows.filter((item) => item.status === eq(url, "status"));
    if (claims.sub !== REP_ID && claims.sub !== ADMIN_ID) rows = rows.filter((item) => item.status === "published");
    if (url.searchParams.get("select")?.includes("club:clubs(")) {
      return json(response, rows.map((item) => {
        const club = clubFixtures.find((candidate) => candidate.id === item.club_id);
        return { id: item.id, title: item.title, club: club ? { slug: club.slug, name: club.name } : null };
      }));
    }
    return json(response, rows);
  }
  if (url.pathname === "/rest/v1/club_announcements" && request.method === "POST") {
    if (claims.sub !== REP_ID && claims.sub !== ADMIN_ID) return json(response, { code: "42501" }, 403);
    const body = await parseBody(request); const created = { ...body, id: "30000000-0000-4000-8000-000000000099", created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
    announcements.push(created); return json(response, created, 201);
  }
  if (url.pathname === "/rest/v1/club_announcements" && request.method === "PATCH") {
    const index = announcements.findIndex((item) => item.id === eq(url, "id") && item.club_id === eq(url, "club_id"));
    if (index < 0 || (claims.sub !== REP_ID && claims.sub !== ADMIN_ID)) return json(response, []);
    announcements[index] = { ...announcements[index], ...await parseBody(request), updated_at: new Date().toISOString() };
    return json(response, [announcements[index]]);
  }
  if (url.pathname === "/rest/v1/rpc/request_club_verification" && request.method === "POST") return json(response, claims.sub === REP_ID ? null : { code: "42501" }, claims.sub === REP_ID ? 200 : 403);
  if (url.pathname === "/rest/v1/rpc/review_club_verification" && request.method === "POST") return json(response, claims.sub === ADMIN_ID ? null : { code: "42501" }, claims.sub === ADMIN_ID ? 200 : 403);
  return false;
}

export const clubTestAccounts = { REP_ID, ADMIN_ID, JOINER_ID };
