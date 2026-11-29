import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, describe, it } from "node:test";
import { PGlite } from "@electric-sql/pglite";

// SCRUM-303 follow-up: the calendar's own items and the class times a
// student commits from a semester plan. Loads the planner chain, adds a plan
// item the old way, then applies the split, which must move it.
const before_split = [
  "20261005010000_roles_and_permissions.sql",
  "20261024120000_create_events.sql",
  "20261024130000_protect_event_ownership.sql",
  "20261028150000_event_management_rules.sql",
  "20261030210000_saved_events_reminders.sql",
  "20261017091812_create_courses.sql",
  "20261031140841_planner_semester_plans.sql",
  "20261031221500_planner_calendar_items.sql",
];
const SPLIT = "20261129220000_calendar_split.sql";

const readMigration = async (name) =>
  (await readFile(new URL(`../../../supabase/migrations/${name}`, import.meta.url), "utf8")).replace(/^﻿/, "");

const users = {
  a: "75000000-0000-4000-8000-000000000001",
  b: "75000000-0000-4000-8000-000000000002",
};
const courseId = "76000000-0000-4000-8000-000000000001";

// Supabase grants anon and authenticated every privilege on new tables and
// functions by default; reproduce that so the tests prove the revokes.
const foundation = `
  create role anon;
  create role authenticated;
  create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid()
  returns uuid language sql stable
  as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  insert into auth.users (id, email) values ('${users.a}', 'a@mail.aub.edu'), ('${users.b}', 'b@mail.aub.edu');
`;

async function as(db, userId, callback) {
  await db.exec(`set role authenticated; set request.jwt.claim.sub = '${userId}';`);
  try {
    return await callback();
  } finally {
    await db.exec("reset role; reset request.jwt.claim.sub;");
  }
}

async function rejectsWith(promise, code) {
  await assert.rejects(promise, (error) => {
    assert.equal(error.code, code, `expected ${code}, got ${error.code}: ${error.message}`);
    return true;
  });
}

const classes = (rows) => JSON.stringify(rows);
const CMPS = { course_code: "CMPS 240", course_name: "Data Structures", section: "1", crn: "90021", weekday: 2, start_minute: 840, end_minute: 915, timezone: "Asia/Beirut", source: "resis" };

describe("SCRUM-303 the calendar, apart from the planner", () => {
  let db;
  let planA;
  let oldItemId;

  before(async () => {
    db = new PGlite();
    await db.exec(foundation);
    for (const name of before_split) await db.exec(await readMigration(name));
    await db.query(
      `insert into public.courses (id, code, name, description, credits, department)
       values ($1, 'CMPS 240', 'Data Structures', 'Synthetic course.', 3, 'Testing')`,
      [courseId],
    );

    // Student A planned Spring 2027 the old way, with a midterm in the plan.
    planA = await as(db, users.a, async () => {
      const plan = (
        await db.query("insert into public.semester_plans (term, starts_on, ends_on) values ('Spring 2027', '2027-01-13', '2027-04-27') returning *")
      ).rows[0];
      const course = (await db.query("insert into public.plan_courses (plan_id, course_id) values ($1, $2) returning id", [plan.id, courseId])).rows[0];
      oldItemId = (
        await db.query(
          `insert into public.plan_items (plan_id, plan_course_id, title, on_date, start_minute, end_minute)
           values ($1, $2, 'Midterm', '2027-03-02', 600, 660) returning id`,
          [plan.id, course.id],
        )
      ).rows[0].id;
      return plan;
    });

    await db.exec(await readMigration(SPLIT));
  });

  after(async () => {
    await db?.close();
  });

  describe("calendar items", () => {
    it("moves items already in plans to their student's calendar, with the same id and course", async () => {
      const rows = await as(db, users.a, async () => (await db.query("select * from public.calendar_items")).rows);
      assert.equal(rows.length, 1);
      assert.equal(rows[0].id, oldItemId);
      assert.equal(rows[0].title, "Midterm");
      assert.equal(rows[0].course_code, "CMPS 240");
      assert.equal(rows[0].start_minute, 600);
    });

    it("lets a student add, edit and remove their own items, on any date, with no plan", async () => {
      await as(db, users.a, async () => {
        const added = (
          await db.query("insert into public.calendar_items (title, on_date) values ('Dentist', '2026-12-20') returning *")
        ).rows[0];
        assert.equal(added.student_id, users.a);
        await db.query("update public.calendar_items set start_minute = 540, end_minute = 600 where id = $1", [added.id]);
        const { rows } = await db.query("delete from public.calendar_items where id = $1 returning id", [added.id]);
        assert.equal(rows.length, 1);
      });
    });

    it("keeps each student's items to themselves", async () => {
      await as(db, users.b, async () => {
        assert.equal((await db.query("select * from public.calendar_items")).rows.length, 0);
        const { rows } = await db.query("update public.calendar_items set title = 'Mine now' where id = $1 returning id", [oldItemId]);
        assert.equal(rows.length, 0);
        await rejectsWith(
          db.query("insert into public.calendar_items (student_id, title, on_date) values ($1, 'Planted', '2027-01-01')", [users.a]),
          "42501",
        );
      });
    });

    it("checks the title, date and times", async () => {
      await as(db, users.a, async () => {
        await rejectsWith(db.query("insert into public.calendar_items (title, on_date) values ('  ', '2027-01-01')"), "23514");
        await rejectsWith(db.query("insert into public.calendar_items (title, on_date) values ('Far', '2040-01-01')"), "23514");
        await rejectsWith(
          db.query("insert into public.calendar_items (title, on_date, start_minute, end_minute) values ('Back to front', '2027-01-01', 600, 540)"),
          "23514",
        );
        await rejectsWith(
          db.query("insert into public.calendar_items (title, on_date, start_minute) values ('Half a time', '2027-01-01', 600)"),
          "23514",
        );
      });
    });
  });

  describe("committing a plan", () => {
    const commit = (userId, planId, rows) =>
      as(db, userId, async () => (await db.query("select public.commit_plan_to_calendar($1, $2::jsonb) as added", [planId, classes(rows)])).rows[0].added);
    const committed = (userId) =>
      as(db, userId, async () => (await db.query("select * from public.calendar_classes order by weekday")).rows);

    it("copies the plan's classes with the term and its official dates from the plan", async () => {
      assert.equal(await commit(users.a, planA.id, [CMPS, { ...CMPS, weekday: 4 }]), 2);
      const rows = await committed(users.a);
      assert.equal(rows.length, 2);
      assert.equal(rows[0].term, "Spring 2027");
      assert.equal(rows[0].starts_on.toISOString().slice(0, 10), "2027-01-13");
      assert.equal(rows[0].ends_on.toISOString().slice(0, 10), "2027-04-27");
      assert.equal(rows[0].plan_id, planA.id);
      assert.equal(rows[0].student_id, users.a);
    });

    it("replaces the term's earlier copy when committed again, and keeps it when the plan changes", async () => {
      assert.equal(await commit(users.a, planA.id, [{ ...CMPS, weekday: 1 }]), 1);
      const rows = await committed(users.a);
      assert.deepEqual(rows.map((row) => row.weekday), [1]);

      // The copy doesn't follow the plan: deleting the plan keeps it.
      await as(db, users.a, () => db.query("delete from public.semester_plans where id = $1", [planA.id]));
      const kept = await committed(users.a);
      assert.equal(kept.length, 1);
      assert.equal(kept[0].plan_id, null);
    });

    it("refuses another student's plan, and bad or oversized class lists", async () => {
      const plan = await as(db, users.a, async () =>
        (await db.query("insert into public.semester_plans (term, starts_on, ends_on) values ('Fall 2027', '2027-08-30', '2027-12-10') returning id")).rows[0],
      );
      await rejectsWith(commit(users.b, plan.id, [CMPS]), "P0002");
      await rejectsWith(commit(users.a, plan.id, Array.from({ length: 201 }, () => CMPS)), "22023");
      await rejectsWith(commit(users.a, plan.id, [{ ...CMPS, start_minute: 900, end_minute: 840 }]), "23514");
      await rejectsWith(as(db, users.a, () => db.query("select public.commit_plan_to_calendar($1, '{}'::jsonb)", [plan.id])), "22023");
    });

    it("lets a student take a term back out, and only their own", async () => {
      await as(db, users.b, async () => {
        const { rows } = await db.query("delete from public.calendar_classes returning id");
        assert.equal(rows.length, 0);
        await rejectsWith(db.query("update public.calendar_classes set weekday = 5"), "42501");
      });
      await as(db, users.a, async () => {
        const { rows } = await db.query("delete from public.calendar_classes where term = 'Spring 2027' returning id");
        assert.equal(rows.length, 1);
      });
    });

    it("is closed to signed-out visitors", async () => {
      await db.exec("set role anon;");
      try {
        await rejectsWith(db.query("select * from public.calendar_items"), "42501");
        await rejectsWith(db.query("select * from public.calendar_classes"), "42501");
        await rejectsWith(db.query("select public.commit_plan_to_calendar($1, '[]'::jsonb)", [planA.id]), "42501");
      } finally {
        await db.exec("reset role;");
      }
    });
  });
});
