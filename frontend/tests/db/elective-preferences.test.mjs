import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { after, before, describe, it } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const OWNER = "00000000-0000-4000-8000-000000000301";
const OTHER = "00000000-0000-4000-8000-000000000302";
describe("elective preferences migration and RLS", () => {
  let db;
  before(async () => {
    db = new PGlite();
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth; create table auth.users(id uuid primary key);
      insert into auth.users values ('${OWNER}'),('${OTHER}');
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      grant usage on schema public, auth to authenticated, anon;
      grant execute on function auth.uid() to authenticated, anon;`);
    for (const name of ["20261017091812_create_courses.sql", "20261028094821_elective_preferences.sql"]) {
      await db.exec(await readFile(new URL(`../../../supabase/migrations/${name}`, import.meta.url), "utf8"));
    }
    await db.exec(`create table public.resis_semesters(id text primary key, active_import_id uuid);
      insert into public.resis_semesters values ('202720','10000000-0000-4000-a000-000000000001'),('202710',null);
      alter table public.resis_semesters enable row level security;
      grant select on public.resis_semesters to authenticated;
      create policy "Students see active semesters" on public.resis_semesters for select to authenticated using(active_import_id is not null);`);
    const extra = (await readdir(new URL("../../../supabase/migrations/", import.meta.url))).find(name => name.endsWith("_elective_offering_preferences.sql"));
    await db.exec(await readFile(new URL(`../../../supabase/migrations/${extra}`, import.meta.url), "utf8"));
    const browse = (await readdir(new URL("../../../supabase/migrations/", import.meta.url))).find(name => name.endsWith("_elective_attribute_browse.sql"));
    await db.exec(await readFile(new URL(`../../../supabase/migrations/${browse}`, import.meta.url), "utf8"));
    await db.exec(await readFile(new URL("../../../supabase/migrations/20261128092554_elective_attribute_any_match.sql", import.meta.url), "utf8"));
    await db.exec("insert into public.courses(code,name,description,credits,department) values ('CMPS 101','Computing','Introduction',3,'CMPS')");
  });
  after(async () => db?.close());
  async function asUser(id, fn) {
    await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${id}',false)`);
    try { return await fn(); } finally { await db.exec("reset role"); }
  }
  it("saves and reloads an owner's preferences", async () => {
    await asUser(OWNER, async () => {
      await db.query("insert into public.elective_preferences(student_id,interests,preferred_workload,academic_goals,completed_course_codes) values ($1, $2, 'light', 'Learn computing', $3)", [OWNER, ["فن"], ["CMPS 101"]]);
      assert.equal((await db.query("select * from public.elective_preferences")).rows[0].student_id, OWNER);
    });
  });
  it("denies cross-user reads, updates, deletes, inserts and owner reassignment", async () => {
    await asUser(OTHER, async () => {
      assert.equal((await db.query("select * from public.elective_preferences")).rows.length, 0);
      assert.equal((await db.query("update public.elective_preferences set academic_goals = 'Tampered' returning *")).rows.length, 0);
      assert.equal((await db.query("delete from public.elective_preferences returning *")).rows.length, 0);
      await assert.rejects(db.query("insert into public.elective_preferences(student_id,interests,preferred_workload,academic_goals) values ($1, '{art}', 'light', 'Tampered')", [OWNER]), e => e.code === "42501");
    });
    await asUser(OWNER, () => assert.rejects(db.query("update public.elective_preferences set student_id=$1", [OTHER]), e => e.code === "42501"));
  });
  it("updates and reloads Unicode preferences without creating another owner's row", async () => {
    await asUser(OWNER, async () => {
      await db.query("update public.elective_preferences set interests=$1, academic_goals=$2, preferred_workload='heavy'", [["تعلم الآلة", "فن"], "تعلم تصميم الروبوتات"]);
      const { rows } = await db.query("select student_id, interests, academic_goals, preferred_workload from public.elective_preferences");
      assert.deepEqual(rows, [{ student_id: OWNER, interests: ["تعلم الآلة", "فن"], academic_goals: "تعلم تصميم الروبوتات", preferred_workload: "heavy" }]);
    });
    await asUser(OTHER, async () => assert.equal((await db.query("select * from public.elective_preferences")).rows.length, 0));
  });
  it("saves blank interests/goals for an active semester while preserving owner RLS", async () => {
    await asUser(OWNER, async () => {
      await db.query(`update public.elective_preferences set interests='{}',academic_goals='',offering_preferences='{"semester_id":"202720","attributes":["Culture and History"]}'`);
      const {rows}=await db.query("select interests,academic_goals from public.elective_preferences");
      assert.deepEqual(rows[0],{interests:[],academic_goals:""});
      await assert.rejects(db.query("update public.elective_preferences set offering_preferences='{}'"),e=>e.code==="23514");
      await db.query("update public.elective_preferences set interests='{art}',academic_goals='تعلم تصميم الروبوتات',offering_preferences='{}'");
    });
  });
  it("rejects unknown catalogue codes and invalid direct database inputs", async () => {
    await asUser(OWNER, async () => {
      for (const sql of ["update public.elective_preferences set completed_course_codes='{FAKE 999}'", "update public.elective_preferences set interests='{NULL}'", "update public.elective_preferences set interests='{}'", "update public.elective_preferences set preferred_workload='invalid'"]) {
        await assert.rejects(db.query(sql), e => e.code === "23514");
      }
    });
  });
  it("enforces input bounds and control-character checks on direct writes", async () => {
    const cases = [
      ["interests", [" "]],
      ["interests", ["x".repeat(61)]],
      ["interests", Array(11).fill("art")],
      ["interests", ["art\nrobotics"]],
      ["academic_goals", "x".repeat(1001)],
      ["academic_goals", "learn\nrobotics"],
      ["completed_course_codes", Array(61).fill("CMPS 101")],
      ["completed_course_codes", [null]],
    ];
    await asUser(OWNER, async () => {
      for (const [column, value] of cases) {
        await assert.rejects(db.query(`update public.elective_preferences set ${column}=$1`, [value]), e => e.code === "23514");
      }
      assert.equal((await db.query("select academic_goals from public.elective_preferences")).rows[0].academic_goals, "تعلم تصميم الروبوتات");
    });
  });
  it("grants no anonymous access", async () => {
    await db.exec("set role anon");
    try {
      for (const sql of ["select * from public.elective_preferences", "update public.elective_preferences set academic_goals='Tampered'", "delete from public.elective_preferences", "truncate public.elective_preferences"]) {
        await assert.rejects(db.query(sql), e => e.code === "42501");
      }
      await assert.rejects(db.query("insert into public.elective_preferences(student_id,interests,preferred_workload,academic_goals) values ($1,'{art}','light','Tampered')", [OTHER]), e => e.code === "42501");
    } finally { await db.exec("reset role"); }
  });
  it("stores private offering filters and clears them without changing other preferences", async () => {
    await asUser(OWNER, async () => {
      const value = { semester_id: "202720", instructors: ["Alice"], attributes: ["Science"], meeting_days: ["M", "W"], earliest_start: "09:00", latest_end: "16:00" };
      await db.query("update public.elective_preferences set offering_preferences=$1::jsonb", [JSON.stringify(value)]);
      assert.deepEqual((await db.query("select offering_preferences from public.elective_preferences")).rows[0].offering_preferences, value);
    });
    await asUser(OTHER, async () => {
      assert.equal((await db.query("select offering_preferences from public.elective_preferences")).rows.length, 0);
      assert.equal((await db.query("update public.elective_preferences set offering_preferences='{}' returning *")).rows.length, 0);
    });
    await asUser(OWNER, async () => {
      await db.query("update public.elective_preferences set offering_preferences='{}'");
      assert.deepEqual((await db.query("select offering_preferences from public.elective_preferences")).rows[0].offering_preferences, {});
    });
  });
  it("persists any/all attribute matching and rejects invalid modes", async () => {
    await asUser(OWNER, async () => {
      for (const attribute_match of ["any", "all"]) {
        const value = {semester_id:"202720",attributes:["Social Sciences I","Social Sciences II"],attribute_match};
        await db.query("update public.elective_preferences set offering_preferences=$1::jsonb", [JSON.stringify(value)]);
        assert.deepEqual((await db.query("select offering_preferences from public.elective_preferences")).rows[0].offering_preferences, value);
      }
      for (const attribute_match of ["invalid", null, 1]) await assert.rejects(
        db.query("update public.elective_preferences set offering_preferences=$1::jsonb", [JSON.stringify({semester_id:"202720",attribute_match})]), e => e.code === "23514");
    });
  });
  it("validates offering JSON, active semesters and time bounds on direct database writes", async () => {
    await asUser(OWNER, async () => {
      for (const value of [[], "bad", { instructors: ["Alice"] }, { semester_id: "202710" }, { semester_id: "999999" },
        { semester_id: "202720", student_id: OTHER }, { semester_id: "202720", instructors: "Alice" },
        { semester_id: "202720", attributes: [null] }, { semester_id: "202720", instructors: Array(11).fill("Alice") },
        { semester_id: "202720", meeting_days: ["X"] }, { semester_id: "202720", earliest_start: "24:00" },
        { semester_id: "202720", earliest_start: "15:00", latest_end: "09:00" }]) {
        await assert.rejects(db.query("update public.elective_preferences set offering_preferences=$1::jsonb", [JSON.stringify(value)]), e => e.code === "23514");
      }
    });
  });

});
