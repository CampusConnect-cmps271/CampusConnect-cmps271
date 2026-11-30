import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, describe, it } from "node:test";
import { PGlite } from "@electric-sql/pglite";

// SCRUM-308: an event a student saved stays readable to them after its
// organizer cancels it, so it can show as "Cancelled" instead of vanishing.
// Nobody else gains anything: other students still can't read it, and it is
// hidden again once the student removes it from their saved events.
const migrationNames = [
  "20261005010000_roles_and_permissions.sql",
  "20261024120000_create_events.sql",
  "20261024130000_protect_event_ownership.sql",
  "20261028150000_event_management_rules.sql",
  "20261030210000_saved_events_reminders.sql",
  "20261130100100_saved_cancelled_events_visible.sql",
];

const migrations = await Promise.all(
  migrationNames.map(async (name) =>
    (await readFile(new URL(`../../../supabase/migrations/${name}`, import.meta.url), "utf8")).replace(/^﻿/, ""),
  ),
);

const organizer = "61000000-0000-4000-8000-000000000001";
const saver = "61000000-0000-4000-8000-000000000002";
const other = "61000000-0000-4000-8000-000000000003";

const foundation = `
  create role anon;
  create role authenticated;
  create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid()
  returns uuid language sql stable
  as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to authenticated;
  grant execute on function auth.uid() to authenticated;
  insert into auth.users (id, email) values
    ('${organizer}', 'organizer@aub.edu'),
    ('${saver}', 'saver@mail.aub.edu'),
    ('${other}', 'other@mail.aub.edu');
`;

async function as(db, userId, callback) {
  await db.exec(`set role authenticated; set request.jwt.claim.sub = '${userId}';`);
  try {
    return await callback();
  } finally {
    await db.exec("reset role; reset request.jwt.claim.sub;");
  }
}

async function createEvent(db, status) {
  const { rows } = await db.query(
    `insert into public.events (organizer_id, title, description, starts_at, ends_at, timezone, location, category, status)
     values ($1, 'Robotics demo night', 'Demo', '2099-11-15T14:00:00Z', '2099-11-15T16:00:00Z', 'Asia/Beirut', 'Bechtel', 'Academics', $2)
     returning id`,
    [organizer, status],
  );
  return rows[0].id;
}

const readable = (db, userId, eventId) =>
  as(db, userId, async () => (await db.query("select id, status from public.events where id = $1", [eventId])).rows);

describe("SCRUM-308 cancelled events a student saved", () => {
  let db;
  let cancelled;

  before(async () => {
    db = new PGlite();
    await db.exec(foundation);
    for (const sql of migrations) await db.exec(sql);

    cancelled = await createEvent(db, "published");
    await as(db, saver, () => db.query("insert into public.saved_events (student_id, event_id) values ($1, $2)", [saver, cancelled]));
    await db.query("update public.events set status = 'cancelled' where id = $1", [cancelled]);
  });

  after(async () => {
    await db?.close();
  });

  it("stay readable to the student who saved them, marked cancelled", async () => {
    assert.deepEqual(await readable(db, saver, cancelled), [{ id: cancelled, status: "cancelled" }]);
  });

  it("stay readable through the saved list's join", async () => {
    const { rows } = await as(db, saver, () =>
      db.query("select s.event_id, e.status from public.saved_events s join public.events e on e.id = s.event_id where e.id = $1", [cancelled]),
    );
    assert.deepEqual(rows, [{ event_id: cancelled, status: "cancelled" }]);
  });

  it("stay hidden from students who didn't save them", async () => {
    assert.deepEqual(await readable(db, other, cancelled), []);
  });

  it("are hidden again once the student removes them from their saved events", async () => {
    await as(db, saver, () => db.query("delete from public.saved_events where event_id = $1", [cancelled]));
    assert.deepEqual(await readable(db, saver, cancelled), []);
  });
});
