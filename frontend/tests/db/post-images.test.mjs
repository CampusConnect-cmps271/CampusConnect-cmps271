import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, beforeEach, describe, it } from "node:test";
import { PGlite } from "@electric-sql/pglite";

// Post images: one image per post in the private "post-images" bucket. Loads
// the migrations it builds on in the order they run on Supabase, over a stand-in
// for Supabase Storage's two tables and its foldername() helper.
const migrationFiles = [
  "20261005010000_roles_and_permissions.sql",
  "20261010130000_create_posts.sql",
  "20261010140000_create_categories.sql",
  "20261010150000_allow_post_editing.sql",
  "20261010160000_fix_post_editing_permissions.sql",
  "20261011130000_allow_post_deletion.sql",
  "20261011140000_fix_post_deletion_rls.sql",
  "20261011160000_fix_deleted_post_visibility.sql",
  "20261011170000_create_post_upvotes.sql",
  "20261011180000_feed_top_sorting.sql",
  "20261012100000_create_post_comments.sql",
  "20261014100000_create_profiles.sql",
  "20261018123712_sprint2_moderation.sql",
  "20261018160000_create_messaging.sql",
  "20261129193000_suspended_students_hidden.sql",
  "20261130140000_post_images.sql",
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

let fileCount = 0;
/** A fresh object name in a student's folder, as the app makes them. */
const imageIn = (folder, extension = "jpg") =>
  `${folder}/00000000-0000-4000-a000-${String(++fileCount).padStart(12, "0")}.${extension}`;

// Supabase grants anon and authenticated every privilege on new tables and
// functions by default, and on storage.objects; reproduce that so the tests
// prove the policies, not missing grants.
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

  create schema storage;
  create table storage.buckets (
    id text primary key, name text not null, public boolean default false,
    file_size_limit bigint, allowed_mime_types text[]
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets (id),
    name text not null,
    owner uuid default nullif(current_setting('request.jwt.claim.sub', true), '')::uuid,
    unique (bucket_id, name)
  );
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language plpgsql as $$
  declare _parts text[];
  begin
    select string_to_array(name, '/') into _parts;
    return _parts[1:array_length(_parts, 1) - 1];
  end
  $$;
  grant usage on schema storage to anon, authenticated, service_role;
  grant all on storage.objects, storage.buckets to anon, authenticated, service_role;

  insert into auth.users (id, email, raw_user_meta_data) values
    ('${ali}', 'ali@mail.aub.edu', '{"full_name": "Ali Hassan"}'),
    ('${bea}', 'bea@mail.aub.edu', '{"full_name": "Bea Khoury"}'),
    ('${moderator}', 'mod@mail.aub.edu', '{"full_name": "Mo Derator"}'),
    ('${admin}', 'admin@mail.aub.edu', '{"full_name": "Ad Min"}');
`;

const isCode = (code) => (error) => error.code === code;

describe("post images", () => {
  let database;

  async function as(userId, callback) {
    await database.exec(
      userId
        ? `set role authenticated; set request.jwt.claim.sub = '${userId}';`
        : "set role anon;",
    );
    try {
      return await callback();
    } finally {
      await database.exec("reset role; reset request.jwt.claim.sub;");
    }
  }

  const upload = (userId, name) =>
    as(userId, () => database.query("insert into storage.objects (bucket_id, name) values ('post-images', $1)", [name]));

  const post = (userId, imagePath, imageAlt = null) =>
    as(userId, async () =>
      (await database.query(
        `insert into public.posts (author_id, title, body, category, image_path, image_alt)
         values ($1, 'Lost umbrella', 'Found near Jafet', 'General', $2, $3) returning id`,
        [userId, imagePath, imageAlt],
      )).rows[0].id,
    );

  /** Which of these object names a student (or, with null, a visitor) can read. */
  const readable = (userId, names) =>
    as(userId, async () =>
      (await database.query("select name from storage.objects where name = any($1) order by name", [names])).rows.map(
        (row) => row.name,
      ),
    );

  /** An image a student uploaded and attached to a new post: [object name, post id]. */
  async function postWithImage(userId) {
    const name = imageIn(userId);
    await upload(userId, name);
    return [name, await post(userId, name, "A blue umbrella")];
  }

  before(async () => {
    database = new PGlite();
    await database.exec(foundation);
    for (const migration of migrations) await database.exec(migration);
    await database.exec(`
      update public.user_roles set role = 'moderator' where user_id = '${moderator}';
      update public.user_roles set role = 'administrator' where user_id = '${admin}';
    `);
  });

  beforeEach(async () => {
    await database.exec("delete from public.user_suspensions;");
  });

  after(async () => {
    await database?.close();
  });

  it("keeps images in a private bucket that takes JPEG, PNG and WebP up to 2 MB", async () => {
    const { rows } = await database.query("select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'post-images'");
    assert.deepEqual(rows, [{ public: false, file_size_limit: 2097152, allowed_mime_types: ["image/jpeg", "image/png", "image/webp"] }]);
  });

  it("lets a student upload only into their own folder, and not while suspended", async () => {
    await upload(ali, imageIn(ali));
    await assert.rejects(upload(ali, imageIn(bea)), isCode("42501"));
    await assert.rejects(upload(null, imageIn(ali)), isCode("42501"));
    await assert.rejects(
      as(ali, () => database.query("insert into storage.objects (bucket_id, name) values ('other-bucket', $1)", [imageIn(ali)])),
      (error) => ["42501", "23503"].includes(error.code),
    );

    await database.exec(`insert into public.user_suspensions (user_id, reason, suspended_by) values ('${ali}', 'Spam', '${admin}');`);
    await assert.rejects(upload(ali, imageIn(ali)), isCode("42501"));
  });

  it("attaches only an image from the author's own folder, once, with a short description", async () => {
    const own = imageIn(ali, "png");
    await upload(ali, own);
    await post(ali, own, "A map of the Green Oval");

    const beas = imageIn(bea);
    await upload(bea, beas);
    await assert.rejects(post(ali, beas), isCode("23514"));
    await assert.rejects(post(ali, `${ali}/../${bea}/x.jpg`), isCode("23514"));
    await assert.rejects(post(ali, imageIn(ali, "gif")), isCode("23514"));
    await assert.rejects(post(ali, own), isCode("23505"));
    await assert.rejects(post(ali, null, "No image to describe"), isCode("23514"));
    await assert.rejects(post(ali, imageIn(ali), "x".repeat(201)), isCode("23514"));
    await assert.rejects(post(ali, imageIn(ali), "   "), isCode("23514"));

    // Nor can an author edit their post to point at someone else's image.
    const [, postId] = await postWithImage(ali);
    await assert.rejects(
      as(ali, () => database.query("update public.posts set image_path = $1 where id = $2", [beas, postId])),
      isCode("23514"),
    );
  });

  it("shows an image to every student who can see its post, and to no signed-out visitor", async () => {
    const [name] = await postWithImage(ali);
    assert.deepEqual(await readable(bea, [name]), [name]);
    assert.deepEqual(await readable(ali, [name]), [name]);
    assert.deepEqual(await readable(null, [name]), []);
  });

  it("keeps an upload that is on no post to its own student", async () => {
    const name = imageIn(ali);
    await upload(ali, name);
    assert.deepEqual(await readable(ali, [name]), [name]);
    assert.deepEqual(await readable(bea, [name]), []);
  });

  it("hides the image of a deleted or removed post, and of a suspended student's posts", async () => {
    const [deleted, deletedPost] = await postWithImage(ali);
    const [removed, removedPost] = await postWithImage(ali);
    const [shown] = await postWithImage(ali);
    await database.query("alter table public.posts disable trigger user");
    await database.query("update public.posts set status = 'deleted' where id = $1", [deletedPost]);
    await database.query("update public.posts set status = 'removed' where id = $1", [removedPost]);
    await database.query("alter table public.posts enable trigger user");

    assert.deepEqual(await readable(bea, [deleted, removed, shown]), [shown]);
    // Moderators still see a removed post's image, to review it.
    assert.deepEqual(await readable(moderator, [removed]), [removed]);

    await database.exec(`insert into public.user_suspensions (user_id, reason, suspended_by) values ('${ali}', 'Spam', '${admin}');`);
    assert.deepEqual(await readable(bea, [shown]), []);
    assert.deepEqual(await readable(moderator, [shown]), [shown]);
  });

  it("lets students delete only their own images", async () => {
    const [name] = await postWithImage(ali);
    const remove = (userId) =>
      as(userId, async () => (await database.query("delete from storage.objects where name = $1 returning name", [name])).rows);
    assert.deepEqual(await remove(bea), []);
    assert.deepEqual(await remove(null), []);
    assert.deepEqual(await remove(ali), [{ name }]);
  });

  it("gives the campus feed each post's image path", async () => {
    const [name, postId] = await postWithImage(ali);
    const plain = await post(ali, null);
    const { rows } = await as(bea, () => database.query("select public.get_campus_feed_page() as feed"));
    const byId = Object.fromEntries(rows[0].feed.posts.map((row) => [row.id, row.image_path]));
    assert.equal(byId[postId], name);
    assert.equal(byId[plain], null);
    await assert.rejects(as(null, () => database.query("select public.get_campus_feed_page()")), isCode("42501"));
  });
});
