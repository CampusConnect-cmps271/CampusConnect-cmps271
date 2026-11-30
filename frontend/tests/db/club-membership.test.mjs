import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, describe, it } from "node:test";
import { PGlite } from "@electric-sql/pglite";

// SCRUM-308: students join and leave clubs themselves: only their own row,
// only as a member, only in a verified club, and not while suspended.
const migrations = await Promise.all(
  ["20261025122138_sprint3_clubs.sql", "20261130110000_club_join_leave.sql"].map((name) =>
    readFile(new URL(`../../../supabase/migrations/${name}`, import.meta.url), "utf8"),
  ),
);

const ADMIN = "62000000-0000-4000-8000-000000000001";
const REP = "62000000-0000-4000-8000-000000000002";
const STUDENT = "62000000-0000-4000-8000-000000000003";
const OTHER = "62000000-0000-4000-8000-000000000004";
const SUSPENDED = "62000000-0000-4000-8000-000000000005";
const VERIFIED = "62000000-0000-4000-8000-000000000010";
const PENDING = "62000000-0000-4000-8000-000000000011";

const isDenied = (error) => error?.code === "42501";

describe("SCRUM-308 joining and leaving a club", () => {
  let db;

  before(async () => {
    db = new PGlite();
    // Supabase grants anon and authenticated every privilege on new tables by
    // default; reproduce that so the test proves the migrations' revokes.
    // Roles and suspensions are stubbed: their real rules have their own tests.
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth; create table auth.users (id uuid primary key);
      insert into auth.users values ('${ADMIN}'), ('${REP}'), ('${STUDENT}'), ('${OTHER}'), ('${SUSPENDED}');
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      grant usage on schema public, auth to anon, authenticated, service_role;
      grant execute on function auth.uid() to anon, authenticated, service_role;
      alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
      create table public.user_roles (user_id uuid primary key, role text not null);
      insert into public.user_roles values ('${ADMIN}', 'administrator');
      create function public.current_user_role() returns text language sql stable security definer set search_path = '' as $$
        select coalesce((select role from public.user_roles where user_id = auth.uid()), 'student')
      $$;
      create table public.suspended (user_id uuid primary key);
      insert into public.suspended values ('${SUSPENDED}');
      create function public.is_current_user_suspended() returns boolean language sql stable security definer set search_path = '' as $$
        select exists (select 1 from public.suspended where user_id = auth.uid())
      $$;
      create table public.audit_log (actor_id uuid, action text, target_type text, target_id uuid, reason text, metadata jsonb);
      create function public.write_audit_log(text,text,uuid,text,jsonb) returns void language sql security definer set search_path = '' as $$
        insert into public.audit_log values (auth.uid(), $1, $2, $3, $4, $5)
      $$;
    `);
    for (const sql of migrations) await db.exec(sql);
    await db.exec(`
      insert into public.clubs (id,slug,name,description,category,verification_status,verification_reviewed_at,verification_reviewed_by) values
        ('${VERIFIED}','robotics-club','Robotics Club','Build robots and share engineering skills.','Technology','verified',now(),'${ADMIN}');
      insert into public.clubs (id,slug,name,description,category) values
        ('${PENDING}','debate-society','Debate Society','Practice public speaking with other students.','Academic');
      insert into public.club_memberships (club_id,user_id,role) values ('${VERIFIED}','${REP}','representative');
    `);
  });

  after(async () => db?.close());

  async function as(id, operation) {
    await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${id}',false)`);
    try {
      return await operation();
    } finally {
      await db.exec("reset role; select set_config('request.jwt.claim.sub','',false)");
    }
  }

  const join = (userId, clubId = VERIFIED, role = "member") =>
    db.query("insert into public.club_memberships (club_id, user_id, role) values ($1, $2, $3)", [clubId, userId, role]);
  const members = async (clubId = VERIFIED) =>
    (await db.query("select user_id, role from public.club_memberships where club_id = $1 order by role, user_id", [clubId])).rows;

  it("lets a student join a verified club as a member, and see their membership", async () => {
    await as(STUDENT, async () => {
      await join(STUDENT);
      assert.deepEqual(await members(), [{ user_id: STUDENT, role: "member" }]);
    });
  });

  it("refuses joining twice", async () => {
    await as(STUDENT, () => assert.rejects(join(STUDENT), (error) => error.code === "23505"));
  });

  it("never lets a student add someone else, or make themselves a representative", async () => {
    await as(OTHER, async () => {
      await assert.rejects(join(STUDENT, VERIFIED), isDenied);
      await assert.rejects(join(OTHER, VERIFIED, "representative"), isDenied);
    });
  });

  it("refuses unverified clubs and suspended students", async () => {
    await as(OTHER, () => assert.rejects(join(OTHER, PENDING), isDenied));
    await as(SUSPENDED, () => assert.rejects(join(SUSPENDED), isDenied));
  });

  it("lets members leave, but never removes someone else or a representative", async () => {
    await as(OTHER, async () => {
      const removed = await db.query("delete from public.club_memberships where club_id = $1 returning user_id", [VERIFIED]);
      assert.deepEqual(removed.rows, []);
    });
    await as(REP, async () => {
      const removed = await db.query("delete from public.club_memberships where club_id = $1 and user_id = $2 returning user_id", [VERIFIED, REP]);
      assert.deepEqual(removed.rows, []);
    });
    await as(STUDENT, async () => {
      const removed = await db.query("delete from public.club_memberships where club_id = $1 and user_id = $2 returning user_id", [VERIFIED, STUDENT]);
      assert.deepEqual(removed.rows, [{ user_id: STUDENT }]);
    });
    assert.deepEqual(await members(), [{ user_id: REP, role: "representative" }]);
  });

  it("gives students no update and signed-out visitors nothing", async () => {
    await as(STUDENT, () =>
      assert.rejects(db.query("update public.club_memberships set role = 'representative' where user_id = $1", [REP]), isDenied),
    );
    await db.exec("set role anon;");
    try {
      await assert.rejects(db.query("select * from public.club_memberships"), isDenied);
      await assert.rejects(join(STUDENT), isDenied);
    } finally {
      await db.exec("reset role;");
    }
  });
});
