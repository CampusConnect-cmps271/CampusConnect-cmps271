import { randomUUID } from "node:crypto";

// SCRUM-308: test-only, in-memory stand-in for event discovery, the event
// page, saving with a reminder and the "going" mark, for events.spec.ts. It
// mimics just enough of PostgREST and RLS: published events are listed for
// everyone; a cancelled one is visible only to its organizer, as the events
// RLS does. Only its own students' saves and marks are answered here, so the
// planner mock keeps its fixtures. Synthetic events, not AUB's.
export const eventTestAccounts = {
  "events-lina@mail.aub.edu": "00000000-0000-4000-8000-0000000000e7",
  "events-omar@mail.aub.edu": "00000000-0000-4000-8000-0000000000e8",
};
const STUDENTS = new Set(Object.values(eventTestAccounts));
const ORGANIZER = "00000000-0000-4000-8000-0000000000e9";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Start of the next whole hour, so the fixtures stay upcoming whenever the suite runs. */
const base = Math.ceil(Date.now() / HOUR) * HOUR;

function makeEvents() {
  const make = (index, title, startsIn, extra = {}) => ({
    id: `00000000-0000-4000-a000-${String(900 + index).padStart(12, "0")}`,
    organizer_id: ORGANIZER,
    title,
    description: `${title}: a synthetic event for the browser tests.`,
    starts_at: new Date(base + startsIn).toISOString(),
    ends_at: new Date(base + startsIn + 2 * HOUR).toISOString(),
    timezone: "Asia/Beirut",
    location: "West Hall",
    category: index % 2 ? "Technology" : "Arts",
    status: "published",
    registration_url: null,
    club_name: "Robotics Club",
    created_at: "2026-11-01T10:00:00Z",
    updated_at: "2026-11-01T10:00:00Z",
    revision: 1,
    ...extra,
  });
  // The first comes first in the list: two days ahead, in the calendar's reach.
  return [
    make(0, "Robotics demo night", 2 * DAY),
    make(1, "Concert in the Green Oval", 3 * DAY),
    ...Array.from({ length: 23 }, (_, index) => make(index + 2, `Campus event ${String(index + 1).padStart(2, "0")}`, (4 + index) * DAY)),
  ];
}

let events = makeEvents();
/** saved_events rows of this mock's students: { student_id, event_id, reminder_enabled, reminder_minutes_before }. */
let saved = [];
/** going_events rows: { student_id, event_id }. */
let going = [];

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

/** A list, or one object when the client asked for one (maybeSingle / single). */
function respond(request, response, status, rows) {
  if ((request.headers.accept ?? "").includes("vnd.pgrst.object")) return send(response, status, rows[0] ?? null);
  return send(response, status, rows);
}

const eq = (params, key) => (params.get(key)?.startsWith("eq.") ? params.get(key).slice(3) : undefined);
// RLS: published events, the organizer's own, and cancelled ones the student saved (SCRUM-308).
const visible = (event, userId) =>
  event.status === "published" ||
  event.organizer_id === userId ||
  (event.status === "cancelled" && saved.some((row) => row.student_id === userId && row.event_id === event.id));

// Returns true when the request was handled here.
export async function handleEvents(request, response, url, { sub: userId }) {
  const path = url.pathname;
  const params = url.searchParams;
  const method = request.method;

  if (path === "/test/events/reset") {
    events = makeEvents();
    saved = [];
    going = [];
    return send(response, 200, {}), true;
  }
  // The fixtures, so a test can find an event's dates without guessing them.
  if (path === "/test/events/fixtures") return send(response, 200, events), true;
  // The organizer cancels an event after students saved it.
  if (path === "/test/events/cancel") {
    const event = events.find((candidate) => candidate.id === params.get("id"));
    if (event) event.status = "cancelled";
    return send(response, 200, {}), true;
  }

  if (path === "/rest/v1/rpc/list_published_events" && method === "POST") {
    const input = await readBody(request);
    const rows = events
      .filter((event) => event.status === "published")
      .filter((event) => !input.p_category || event.category === input.p_category)
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    return send(response, 200, rows.slice(input.p_offset ?? 0, (input.p_offset ?? 0) + (input.p_limit ?? 21))), true;
  }
  if (path === "/rest/v1/rpc/list_published_event_categories" && method === "POST") {
    const categories = [...new Set(events.filter((event) => event.status === "published").map((event) => event.category))].sort();
    return send(response, 200, categories.map((category) => ({ category }))), true;
  }
  if (path === "/rest/v1/rpc/can_manage_events" && method === "POST") return send(response, 200, false), true;

  if (path === "/rest/v1/events" && method === "GET") {
    const id = eq(params, "id");
    // Event lookups by id are all this mock's: an unknown id is simply no row.
    if (!id) return false;
    const status = eq(params, "status");
    const rows = events.filter((event) => event.id === id && visible(event, userId) && (!status || event.status === status));
    return respond(request, response, 200, rows), true;
  }

  // Saves and going marks: this mock's students only.
  if (!STUDENTS.has(userId)) return false;

  if (path === "/rest/v1/saved_events") {
    const eventId = eq(params, "event_id");
    const mine = (row) => row.student_id === userId && (!eventId || row.event_id === eventId);
    if (method === "GET") {
      const rows = saved
        .filter(mine)
        .map((row) => ({ ...row, events: events.find((event) => event.id === row.event_id) ?? null }))
        // RLS, embedded or not: a cancelled event stays visible to students who saved it.
        .filter((row) => row.events && visible(row.events, userId))
        .map((row) => ({
          ...row,
          going_events: going.some((mark) => mark.student_id === userId && mark.event_id === row.event_id) ? { event_id: row.event_id } : null,
        }));
      return respond(request, response, 200, rows), true;
    }
    if (method === "POST") {
      const input = await readBody(request);
      const event = events.find((candidate) => candidate.id === input.event_id);
      if (!event || event.status !== "published") return send(response, 409, { code: "23503", message: "not an upcoming published event" }), true;
      if (saved.some((row) => row.student_id === userId && row.event_id === input.event_id)) {
        return send(response, 409, { code: "23505", message: "duplicate key" }), true;
      }
      const row = { student_id: userId, event_id: input.event_id, reminder_enabled: Boolean(input.reminder_enabled), reminder_minutes_before: input.reminder_minutes_before ?? 60 };
      saved.push(row);
      return respond(request, response, 201, [row]), true;
    }
    if (method === "PATCH") {
      const row = saved.find(mine);
      if (!row) return respond(request, response, 200, []), true;
      Object.assign(row, await readBody(request));
      return respond(request, response, 200, [row]), true;
    }
    if (method === "DELETE") {
      const removed = saved.filter(mine);
      saved = saved.filter((row) => !mine(row));
      // going_events references saved_events: unsaving removes the mark.
      going = going.filter((mark) => !(mark.student_id === userId && removed.some((row) => row.event_id === mark.event_id)));
      return respond(request, response, 200, removed), true;
    }
  }

  if (path === "/rest/v1/going_events") {
    if (method === "POST") {
      const { event_id: eventId } = await readBody(request);
      if (!saved.some((row) => row.student_id === userId && row.event_id === eventId)) {
        return send(response, 409, { code: "23503", message: "save it first" }), true;
      }
      if (!going.some((mark) => mark.student_id === userId && mark.event_id === eventId)) going.push({ student_id: userId, event_id: eventId, id: randomUUID() });
      return send(response, 201, [{ event_id: eventId }]), true;
    }
    if (method === "DELETE") {
      const eventId = eq(params, "event_id");
      going = going.filter((mark) => !(mark.student_id === userId && mark.event_id === eventId));
      return send(response, 204), true;
    }
  }

  return false;
}

export const eventFixtures = () => events;
