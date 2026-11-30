import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, describe, it } from "node:test";
import { PGlite } from "@electric-sql/pglite";

// SCRUM-308: cross-student boundaries no other db test checked. Upvotes: one
// student can't vote as another or take another's vote away. Suspensions:
// only administrators read them, nobody writes them directly. Loads the
// migrations these build on, in the order they run on Supabase.
const migrationFiles = [
  "20261005010000_roles_and_permissions.sql",
  "20261010130000_create_posts.sql",
  "20261010150000_allow_post_editing.sql",
  "20261010160000_fix_post_editing_permissions.sql",
  "20261011130000_allow_post_deletion.sql",
  "20261011140000_fix_post_deletion_rls.sql",
  "20261011160000_fix_deleted_post_visibility.sql",
  "20261011170000_create_post_upvotes.sql",
  "20261012100000_create_post_comments.sql",
  "20261018123712_sprint2_moderation.sql",
  "20261130100000_post_upvotes_grants.sql",
];

const migrations = await Promise.all(
  migrationFiles.map((file) => readFile(new URL(`../../../supabase/migrations/${file}`, import.meta.url), "utf8")),
);

const alice = "00000000-0000-4000-8000-0000000000f1";
const bilal = "00000000-0000-4000-8000-0000000000f2";
const admin = "00000000-0000-4000-8000-0000000000f3";
const post = "00000000-0000-4000-8000-0000000000f4";

// Supabase grants anon and authenticated every privilege on new tables and
// functions by default; reproduce that so the tests prove the revokes.
const foundation = `
  create role anon;
  create role authenticated;
  create role service_role bypassrls;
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
  insert into auth.users (id, email) values
    ('${alice}', 'alice@mail.aub.edu'),
    ('${bilal}', 'bilal@mail.aub.edu'),
    ('${admin}', 'admin@mail.aub.edu');
`;

async function as(db, userId, callback) {
  await db.exec(`set role authenticated; set request.jwt.claim.sub = '${userId}';`);
  try {
    return await callback();
  } finally {
    await db.exec("reset role; reset request.jwt.claim.sub;");
  }
}

const isCode = (code) => (error) => error.code === code;

describe("SCRUM-308 cross-student boundaries", () => {
  let db;

  before(async () => {
    db = new PGlite();
    await db.exec(foundation);
    for (const migration of migrations) await db.exec(migration);
    await db.exec(`
      update public.user_roles set role = 'administrator' where user_id = '${admin}';
      insert into public.posts (id, author_id, title, body, category)
      values ('${post}', '${bilal}', 'Study group', 'Jafet, 7pm', 'General');
    `);
  });

  after(async () => {
    await db?.close();
  });

  describe("upvotes", () => {
    it("lets a student upvote as themselves, and everyone count it", async () => {
      await as(db, alice, () => db.query("insert into public.post_upvotes (post_id, user_id) values ($1, $2)", [post, alice]));
      const counted = await as(db, bilal, async () => (await db.query("select count(*)::int as n from public.post_upvotes where post_id = $1", [post])).rows[0].n);
      assert.equal(counted, 1);
    });

    it("never lets a student vote as someone else", async () => {
      await as(db, bilal, () =>
        assert.rejects(db.query("insert into public.post_upvotes (post_id, user_id) values ($1, $2)", [post, admin]), isCode("42501")),
      );
    });

    it("never lets a student take away someone else's vote", async () => {
      const removed = await as(db, bilal, async () => (await db.query("delete from public.post_upvotes where user_id = $1 returning *", [alice])).rows);
      assert.equal(removed.length, 0);
      const { rows } = await db.query("select user_id from public.post_upvotes where post_id = $1", [post]);
      assert.deepEqual(rows.map((row) => row.user_id), [alice]);
    });

    it("gives signed-out visitors no access at all", async () => {
      await db.exec("set role anon;");
      try {
        await assert.rejects(db.query("select * from public.post_upvotes"), isCode("42501"));
        await assert.rejects(db.query("insert into public.post_upvotes (post_id, user_id) values ($1, $2)", [post, alice]), isCode("42501"));
        await assert.rejects(db.query("delete from public.post_upvotes"), isCode("42501"));
      } finally {
        await db.exec("reset role;");
      }
    });

    it("lets students select, insert and delete votes, nothing more", async () => {
      await as(db, alice, async () => {
        await assert.rejects(db.query("update public.post_upvotes set user_id = $1", [alice]), isCode("42501"));
        await assert.rejects(db.query("truncate public.post_upvotes"), isCode("42501"));
      });
    });
  });

  describe("suspensions", () => {
    before(async () => {
      await as(db, admin, () => db.query("select public.admin_set_suspension($1, 'Repeated violations', null)", [bilal]));
    });

    it("are read by administrators only: not by other students, nor by the suspended student", async () => {
      const read = (userId) => as(db, userId, async () => (await db.query("select user_id from public.user_suspensions")).rows);
      assert.deepEqual((await read(admin)).map((row) => row.user_id), [bilal]);
      assert.deepEqual(await read(alice), []);
      assert.deepEqual(await read(bilal), []);
    });

    it("can't be written directly by a student, or lifted by one", async () => {
      await as(db, alice, async () => {
        await assert.rejects(
          db.query("insert into public.user_suspensions (user_id, reason, suspended_by) values ($1, 'Mine now', $1)", [bilal]),
          isCode("42501"),
        );
        await assert.rejects(db.query("select public.admin_lift_suspension($1, 'Let him back')", [bilal]), isCode("42501"));
      });
      await as(db, bilal, () => assert.rejects(db.query("select public.admin_lift_suspension($1, 'Let me back')", [bilal]), isCode("42501")));
      const { rows } = await db.query("select lifted_at from public.user_suspensions where user_id = $1", [bilal]);
      assert.equal(rows[0].lifted_at, null);
    });

    it("tell the suspended student only about their own suspension", async () => {
      const own = await as(db, bilal, async () => (await db.query("select reason from public.current_suspension()")).rows);
      assert.deepEqual(own, [{ reason: "Repeated violations" }]);
      const other = await as(db, alice, async () => (await db.query("select reason from public.current_suspension()")).rows);
      assert.deepEqual(other, []);
    });
  });
});
