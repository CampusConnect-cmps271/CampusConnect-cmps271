import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, beforeEach, describe, it } from "node:test";
import { PGlite } from "@electric-sql/pglite";

// Post images: up to 10 images per post, each with a thumbnail, in the private
// "post-images" bucket (20261130140000, then 20261130160000). Loads the
// migrations it builds on in the order they run on Supabase, over a stand-in
// for Supabase Storage's two tables and its foldername() helper. A post with
// an image from the first version is made between the two, to check it moves.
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
const galleries = "20261130160000_post_image_galleries.sql";

const read = (file) => readFile(new URL(`../../../supabase/migrations/${file}`, import.meta.url), "utf8");
const migrations = await Promise.all(migrationFiles.map(read));
const galleriesMigration = await read(galleries);

const ali = "00000000-0000-4000-8000-0000000000c1";
const bea = "00000000-0000-4000-8000-0000000000c2";
const moderator = "00000000-0000-4000-8000-0000000000c3";
const admin = "00000000-0000-4000-8000-0000000000c4";

let fileCount = 0;
/** A fresh image name and its thumbnail's, in a student's folder, as the server makes them. */
function imageIn(folder, extension = "jpg") {
  const id = `00000000-0000-4000-a000-${String(++fileCount).padStart(12, "0")}`;
  return { path: `${folder}/${id}.${extension}`, thumb: `${folder}/${id}.thumb.${extension}` };
}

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
  let legacyPost;
  let legacyImage;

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

  /** Stores files as the server does, with the secret key (no RLS). */
  async function store(...names) {
    for (const name of names) {
      await database.query("insert into storage.objects (bucket_id, name, owner) values ('post-images', $1, $2)", [
        name,
        name.split("/")[0],
      ]);
    }
  }

  const createPost = (userId, paths, thumbs) =>
    as(userId, async () =>
      (await database.query(
        "select public.create_post_with_images('Lost umbrella', 'Found near Jafet', 'General', $1, $2) as id",
        [paths, thumbs],
      )).rows[0].id,
    );

  /** Uploads `count` images for a student and posts them: [post id, images]. */
  async function postWithImages(userId, count = 1) {
    const images = Array.from({ length: count }, () => imageIn(userId));
    await store(...images.flatMap((image) => [image.path, image.thumb]));
    const id = await createPost(userId, images.map((image) => image.path), images.map((image) => image.thumb));
    return [id, images];
  }

  /** Which of these object names a student (or, with null, a visitor) can read. */
  const readable = (userId, names) =>
    as(userId, async () =>
      (await database.query("select name from storage.objects where name = any($1) order by name", [names])).rows.map(
        (row) => row.name,
      ),
    );

  const postCount = async () => Number((await database.query("select count(*) from public.posts")).rows[0].count);

  before(async () => {
    database = new PGlite();
    await database.exec(foundation);
    for (const migration of migrations) await database.exec(migration);
    await database.exec(`
      update public.user_roles set role = 'moderator' where user_id = '${moderator}';
      update public.user_roles set role = 'administrator' where user_id = '${admin}';
    `);
    // A post with an image from the first version, before galleries.
    legacyImage = imageIn(ali).path;
    await store(legacyImage);
    legacyPost = (await database.query(
      "insert into public.posts (author_id, title, body, category, image_path) values ($1, 'Old', 'One image', 'General', $2) returning id",
      [ali, legacyImage],
    )).rows[0].id;
    await database.exec(galleriesMigration);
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

  it("lets students write to the bucket only through the server, which checks and limits uploads", async () => {
    await assert.rejects(
      as(ali, () => database.query("insert into storage.objects (bucket_id, name) values ('post-images', $1)", [imageIn(ali).path])),
      isCode("42501"),
    );
    await assert.rejects(
      as(null, () => database.query("insert into storage.objects (bucket_id, name) values ('post-images', $1)", [imageIn(ali).path])),
      isCode("42501"),
    );
  });

  it("posts 1 to 10 images in order, with their thumbnails, as one request", async () => {
    const [postId, images] = await postWithImages(ali, 3);
    const { rows } = await database.query("select position, path, thumb_path from public.post_images where post_id = $1 order by position", [postId]);
    assert.deepEqual(rows, images.map((image, position) => ({ position, path: image.path, thumb_path: image.thumb })));

    const [, ten] = await postWithImages(ali, 10);
    assert.equal(ten.length, 10);

    const eleven = Array.from({ length: 11 }, () => imageIn(ali));
    await assert.rejects(createPost(ali, eleven.map((i) => i.path), eleven.map((i) => i.thumb)), isCode("22023"));
    await assert.rejects(createPost(ali, [], []), isCode("22023"));
    const one = imageIn(ali);
    await assert.rejects(createPost(ali, [one.path], []), isCode("22023"));
  });

  it("takes only the author's own uploads, each once, and keeps nothing when one is refused", async () => {
    const before = await postCount();
    const beas = imageIn(bea);
    const own = imageIn(ali);
    await assert.rejects(createPost(ali, [own.path, beas.path], [own.thumb, beas.thumb]), isCode("42501"));
    await assert.rejects(createPost(ali, [own.path], [beas.thumb]), isCode("42501"));
    await assert.rejects(createPost(ali, [`${ali}/../${bea}/x.jpg`], [own.thumb]), isCode("23514"));
    await assert.rejects(createPost(ali, [imageIn(ali, "gif").path], [own.thumb]), isCode("23514"));
    await assert.rejects(createPost(ali, [own.path, own.path], [own.thumb, own.thumb]), isCode("23505"));
    assert.equal(await postCount(), before);

    await database.exec(`insert into public.user_suspensions (user_id, reason, suspended_by) values ('${ali}', 'Spam', '${admin}');`);
    await assert.rejects(createPost(ali, [own.path], [own.thumb]), isCode("42501"));
    assert.equal(await postCount(), before);
  });

  it("lets nobody add images to someone else's post, or change or remove a post's images", async () => {
    const [beasPost] = await postWithImages(bea);
    const mine = imageIn(ali);
    await assert.rejects(
      as(ali, () =>
        database.query("insert into public.post_images (post_id, position, path, thumb_path) values ($1, 5, $2, $3)", [
          beasPost,
          mine.path,
          mine.thumb,
        ]),
      ),
      isCode("42501"),
    );
    await assert.rejects(as(bea, () => database.query("update public.post_images set position = 9 where post_id = $1", [beasPost])), isCode("42501"));
    await assert.rejects(as(bea, () => database.query("delete from public.post_images where post_id = $1", [beasPost])), isCode("42501"));
    await assert.rejects(as(null, () => database.query("select * from public.post_images")), isCode("42501"));
  });

  it("shows a post's images and thumbnails to every student who can see it, and to no signed-out visitor", async () => {
    const [postId, [image]] = await postWithImages(ali);
    assert.deepEqual(await readable(bea, [image.path, image.thumb]), [image.path, image.thumb].sort());
    assert.equal((await as(bea, () => database.query("select path from public.post_images where post_id = $1", [postId]))).rows.length, 1);
    assert.deepEqual(await readable(null, [image.path, image.thumb]), []);
  });

  it("keeps an upload that is on no post to its own student", async () => {
    const image = imageIn(ali);
    await store(image.path);
    assert.deepEqual(await readable(ali, [image.path]), [image.path]);
    assert.deepEqual(await readable(bea, [image.path]), []);
  });

  it("hides the images of a deleted or removed post, and of a suspended student's posts", async () => {
    const [deletedPost, [deleted]] = await postWithImages(ali);
    const [removedPost, [removed]] = await postWithImages(ali);
    const [, [shown]] = await postWithImages(ali);
    await database.query("alter table public.posts disable trigger user");
    await database.query("update public.posts set status = 'deleted' where id = $1", [deletedPost]);
    await database.query("update public.posts set status = 'removed' where id = $1", [removedPost]);
    await database.query("alter table public.posts enable trigger user");

    const names = [deleted.path, deleted.thumb, removed.path, removed.thumb, shown.path, shown.thumb];
    assert.deepEqual(await readable(bea, names), [shown.path, shown.thumb].sort());
    // Moderators still see a removed post's images, to review them.
    assert.deepEqual(await readable(moderator, [removed.path]), [removed.path]);

    await database.exec(`insert into public.user_suspensions (user_id, reason, suspended_by) values ('${ali}', 'Spam', '${admin}');`);
    assert.deepEqual(await readable(bea, [shown.path]), []);
    assert.deepEqual(await readable(moderator, [shown.path]), [shown.path]);
  });

  it("lets students delete only their own images", async () => {
    const [, [image]] = await postWithImages(ali);
    const remove = (userId) =>
      as(userId, async () => (await database.query("delete from storage.objects where name = $1 returning name", [image.path])).rows);
    assert.deepEqual(await remove(bea), []);
    assert.deepEqual(await remove(null), []);
    assert.deepEqual(await remove(ali), [{ name: image.path }]);
  });

  it("gives the campus feed each post's first thumbnail and how many images it has", async () => {
    const [postId, images] = await postWithImages(ali, 4);
    const plain = (await database.query(
      "insert into public.posts (author_id, title, body, category) values ($1, 'Plain', 'No images', 'General') returning id",
      [ali],
    )).rows[0].id;
    const { rows } = await as(bea, () => database.query("select public.get_campus_feed_page() as feed"));
    const byId = Object.fromEntries(rows[0].feed.posts.map((row) => [row.id, [row.cover_path, row.image_count]]));
    assert.deepEqual(byId[postId], [images[0].thumb, 4]);
    assert.deepEqual(byId[plain], [null, 0]);
    await assert.rejects(as(null, () => database.query("select public.get_campus_feed_page()")), isCode("42501"));
  });

  it("moves an image posted before galleries over, and it keeps showing", async () => {
    const { rows } = await database.query("select position, path, thumb_path from public.post_images where post_id = $1", [legacyPost]);
    assert.deepEqual(rows, [{ position: 0, path: legacyImage, thumb_path: legacyImage }]);
    assert.deepEqual(await readable(bea, [legacyImage]), [legacyImage]);
  });

  it("gives signed-out visitors no access to post_images, and students only select and insert", async () => {
    const privileges = async (role) =>
      (await database.query(
        "select privilege_type from information_schema.role_table_grants where table_schema = 'public' and table_name = 'post_images' and grantee = $1 order by privilege_type",
        [role],
      )).rows.map((row) => row.privilege_type);
    assert.deepEqual(await privileges("anon"), []);
    assert.deepEqual(await privileges("authenticated"), ["INSERT", "SELECT"]);
  });
});
