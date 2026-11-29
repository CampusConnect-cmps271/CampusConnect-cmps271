import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, beforeEach, describe, it } from "node:test";
import { PGlite } from "@electric-sql/pglite";

// SCRUM-305: while a student is suspended their posts are hidden from other
// students and nobody can message them or be messaged by them. Loads the
// migrations it builds on in the order they run on Supabase.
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
  "20261014100000_create_profiles.sql",
  "20261018123712_sprint2_moderation.sql",
  "20261018160000_create_messaging.sql",
  "20261129193000_suspended_students_hidden.sql",
];

const migrations = await Promise.all(
  migrationFiles.map((file) =>
    readFile(new URL(`../../../supabase/migrations/${file}`, import.meta.url), "utf8"),
  ),
);

const ali = "00000000-0000-4000-8000-0000000000c1";
const bea = "00000000-0000-4000-8000-0000000000c2";
const moderator = "00000000-0000-4000-8000-0000000000c3";
const admin = "00000000-0000-4000-8000-0000000000c4";
const alisPost = "00000000-0000-4000-8000-0000000000d1";
const beasPost = "00000000-0000-4000-8000-0000000000d2";
const beasRemovedPost = "00000000-0000-4000-8000-0000000000d3";

// Supabase grants anon and authenticated every privilege on new tables and
// functions by default; reproduce that so the tests prove the revokes.
const foundation = `
  create role anon;
  create role authenticated;
  create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
  create function auth.uid()
  returns uuid language sql stable
  as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  create publication supabase_realtime;
  insert into auth.users (id, email, raw_user_meta_data) values
    ('${ali}', 'ali@mail.aub.edu', '{"full_name": "Ali Hassan"}'),
    ('${bea}', 'bea@mail.aub.edu', '{"full_name": "Bea Khoury"}'),
    ('${moderator}', 'mod@mail.aub.edu', '{"full_name": "Mo Derator"}'),
    ('${admin}', 'admin@mail.aub.edu', '{"full_name": "Ad Min"}');
`;

async function as(database, userId, callback) {
  await database.exec(`set role authenticated; set request.jwt.claim.sub = '${userId}';`);
  try {
    return await callback();
  } finally {
    await database.exec("reset role; reset request.jwt.claim.sub;");
  }
}

const isCode = (code) => (error) => error.code === code;

describe("SCRUM-305 suspended students are out of sight", () => {
  let database;

  const visiblePosts = (userId) =>
    as(database, userId, async () =>
      (await database.query("select id from public.posts order by id")).rows.map((row) => row.id),
    );

  const startConversation = (userId, otherId) =>
    as(database, userId, async () =>
      (await database.query("select public.start_conversation($1) as id", [otherId])).rows[0].id,
    );

  const send = (userId, conversationId, body) =>
    as(database, userId, () =>
      database.query("insert into public.messages (conversation_id, sender_id, body) values ($1, $2, $3)", [
        conversationId,
        userId,
        body,
      ]),
    );

  async function suspend(userId, { from = "now()", until = "null" } = {}) {
    await database.exec(`
      insert into public.user_suspensions (user_id, reason, suspended_by, suspended_at, suspended_until)
      values ('${userId}', 'Repeated spam', '${admin}', ${from}, ${until});
    `);
  }

  before(async () => {
    database = new PGlite();
    await database.exec(foundation);
    for (const migration of migrations) await database.exec(migration);
    await database.exec(`
      update public.user_roles set role = 'moderator' where user_id = '${moderator}';
      update public.user_roles set role = 'administrator' where user_id = '${admin}';
      insert into public.posts (id, author_id, title, body, category, status) values
        ('${alisPost}', '${ali}', 'Study group', 'Jafet, 7pm', 'General', 'published'),
        ('${beasPost}', '${bea}', 'Selling notes', 'Cheap', 'General', 'published'),
        ('${beasRemovedPost}', '${bea}', 'Spam', 'Spam', 'General', 'removed');
    `);
  });

  beforeEach(async () => {
    await database.exec("delete from public.user_suspensions;");
  });

  after(async () => {
    await database?.close();
  });

  it("hides a suspended student's posts from other students, and shows them again once it is lifted", async () => {
    assert.deepEqual(await visiblePosts(ali), [alisPost, beasPost, beasRemovedPost]);

    await suspend(bea);
    assert.deepEqual(await visiblePosts(ali), [alisPost]);

    await database.exec(`update public.user_suspensions set lifted_at = now(), lifted_by = '${admin}' where user_id = '${bea}';`);
    assert.deepEqual(await visiblePosts(ali), [alisPost, beasPost, beasRemovedPost]);
  });

  it("shows them again by itself once a dated suspension has ended", async () => {
    await suspend(bea, { from: "now() - interval '3 days'", until: "now() - interval '1 hour'" });
    assert.deepEqual(await visiblePosts(ali), [alisPost, beasPost, beasRemovedPost]);

    await database.exec("delete from public.user_suspensions;");
    await suspend(bea, { until: "now() + interval '3 days'" });
    assert.deepEqual(await visiblePosts(ali), [alisPost]);
  });

  it("deletes nothing: the student still sees their own posts, and moderators see everything", async () => {
    await suspend(bea);
    assert.deepEqual(await visiblePosts(bea), [alisPost, beasPost, beasRemovedPost]);
    assert.deepEqual(await visiblePosts(moderator), [alisPost, beasPost, beasRemovedPost]);
    assert.deepEqual(await visiblePosts(admin), [alisPost, beasPost, beasRemovedPost]);

    const { rows } = await database.query("select status from public.posts where author_id = $1 order by id", [bea]);
    assert.deepEqual(rows.map((row) => row.status), ["published", "removed"]);
  });

  it("refuses a new conversation with a suspended student, or started by one", async () => {
    await suspend(bea);
    await assert.rejects(startConversation(ali, bea), isCode("42501"));
    await assert.rejects(startConversation(bea, ali), isCode("42501"));
  });

  it("quiets an existing conversation both ways while either student is suspended", async () => {
    const conversation = await startConversation(ali, bea);
    await send(ali, conversation, "Still on for tonight?");

    await suspend(bea);
    await assert.rejects(send(ali, conversation, "Hello?"), isCode("42501"));
    await assert.rejects(send(bea, conversation, "Yes"), isCode("42501"));

    await database.exec(`update public.user_suspensions set lifted_at = now(), lifted_by = '${admin}' where user_id = '${bea}';`);
    await send(bea, conversation, "Back now");
    assert.equal(await startConversation(ali, bea), conversation);
  });

  it("answers is_user_suspended for signed-in students only, with a plain yes or no", async () => {
    await suspend(bea);
    const ask = (userId) =>
      as(database, userId, async () =>
        (await database.query("select public.is_user_suspended($1) as suspended", [bea])).rows[0].suspended,
      );
    assert.equal(await ask(ali), true);
    await database.exec("delete from public.user_suspensions;");
    assert.equal(await ask(ali), false);

    await database.exec("set role anon;");
    try {
      await assert.rejects(database.query("select public.is_user_suspended($1)", [bea]), isCode("42501"));
    } finally {
      await database.exec("reset role;");
    }
  });
});
