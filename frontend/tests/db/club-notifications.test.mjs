import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, describe, it } from "node:test";
import { PGlite } from "@electric-sql/pglite";

// SCRUM-304: club members are notified when their club publishes an
// announcement. Runs the real clubs migration and the new one, on a minimal
// notifications table shaped as hosted has it after the event-reminder
// migration (as event-reminder-delivery.test.mjs does).
const read = (name) => readFile(new URL(`../../../supabase/migrations/${name}`, import.meta.url), "utf8");
const clubsMigration = await read("20261025122138_sprint3_clubs.sql");
const notificationsMigration = await read("20261129171500_club_announcement_notifications.sql");

const ADMIN = "00000000-0000-4000-8000-000000000001";
const REP = "00000000-0000-4000-8000-000000000002";
const MEMBER = "00000000-0000-4000-8000-000000000003";
const OTHER_MEMBER = "00000000-0000-4000-8000-000000000004";
const OUTSIDER = "00000000-0000-4000-8000-000000000005";
const CLUB = "00000000-0000-4000-8000-000000000010";

describe("SCRUM-304 club announcement notifications", () => {
  let db;

  before(async () => {
    db = new PGlite();
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth; create table auth.users (id uuid primary key);
      insert into auth.users values ('${ADMIN}'), ('${REP}'), ('${MEMBER}'), ('${OTHER_MEMBER}'), ('${OUTSIDER}');
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      create table public.user_roles (user_id uuid primary key, role text not null);
      insert into public.user_roles values ('${ADMIN}', 'administrator'), ('${REP}', 'club_representative');
      create function public.current_user_role() returns text language sql stable security definer set search_path = '' as $$
        select role from public.user_roles where user_id = auth.uid()
      $$;
      create table public.audit_log (actor_id uuid, action text, target_type text, target_id uuid, reason text, metadata jsonb);
      create function public.write_audit_log(text,text,uuid,text,jsonb) returns void language sql security definer set search_path = '' as $$
        insert into public.audit_log values (auth.uid(), $1, $2, $3, $4, $5)
      $$;
      grant usage on schema public, auth to anon, authenticated, service_role;
      grant execute on function auth.uid() to anon, authenticated, service_role;

      -- The notifications table as hosted has it after 20261030220000 (no
      -- policies needed here: the trigger writes as its owner).
      create table public.notifications (
        id uuid primary key default gen_random_uuid(),
        recipient_id uuid not null references auth.users(id) on delete cascade,
        type text not null,
        actor_id uuid references auth.users(id) on delete cascade,
        conversation_id uuid,
        post_id uuid,
        comment_id uuid,
        event_id uuid,
        event_remind_at timestamptz,
        created_at timestamptz not null default now(),
        read_at timestamptz,
        constraint notifications_type_check check (type in ('message', 'post_comment', 'comment_reply', 'content_removed', 'event_reminder')),
        constraint notifications_links_check check (true)
      );
    `);
    await db.exec(clubsMigration);
    await db.exec(notificationsMigration);
    await db.exec(`
      insert into public.clubs (id,slug,name,description,category,verification_status,verification_reviewed_at,verification_reviewed_by)
      values ('${CLUB}','robotics-club','Robotics Club','Build robots and share engineering skills.','Technology','verified',now(),'${ADMIN}');
      insert into public.club_memberships (club_id,user_id,role) values
        ('${CLUB}','${REP}','representative'),
        ('${CLUB}','${MEMBER}','member'),
        ('${CLUB}','${OTHER_MEMBER}','member');
    `);
  });
  after(async () => db?.close());

  async function asUser(id, operation) {
    await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${id}',false)`);
    try {
      return await operation();
    } finally {
      await db.exec("reset role; select set_config('request.jwt.claim.sub','',false)");
    }
  }

  /** The representative posts an announcement through RLS, as the app does. */
  async function announce(title, status) {
    return asUser(REP, async () => {
      const { rows } = await db.query(
        // As the app's action does, a published announcement carries its time.
        "insert into public.club_announcements (club_id, author_id, title, body, status, published_at) values ($1, $2, $3, 'Meet in the robotics lab at 5.', $4, case when $4 = 'published' then now() end) returning id",
        [CLUB, REP, title, status],
      );
      return rows[0].id;
    });
  }

  async function recipients(announcementId) {
    const { rows } = await db.query(
      "select recipient_id from public.notifications where type = 'club_announcement' and club_announcement_id = $1 order by recipient_id",
      [announcementId],
    );
    return rows.map((row) => row.recipient_id);
  }

  it("notifies every member but the author when an announcement is published", async () => {
    const id = await announce("Build night this Friday", "published");
    assert.deepEqual(await recipients(id), [MEMBER, OTHER_MEMBER]);

    const { rows } = await db.query(
      "select actor_id, conversation_id, post_id, comment_id, event_id, read_at from public.notifications where club_announcement_id = $1",
      [id],
    );
    for (const row of rows) {
      assert.deepEqual(row, { actor_id: null, conversation_id: null, post_id: null, comment_id: null, event_id: null, read_at: null });
    }
  });

  it("notifies no one about a draft, then once when it is published, and never twice", async () => {
    const id = await announce("Draft: lab safety talk", "draft");
    assert.deepEqual(await recipients(id), []);

    await asUser(REP, () => db.query("update public.club_announcements set status = 'published' where id = $1", [id]));
    assert.deepEqual(await recipients(id), [MEMBER, OTHER_MEMBER]);

    // Unpublished and published again: still one each.
    await asUser(REP, () => db.query("update public.club_announcements set status = 'draft' where id = $1", [id]));
    await asUser(REP, () => db.query("update public.club_announcements set status = 'published' where id = $1", [id]));
    assert.deepEqual(await recipients(id), [MEMBER, OTHER_MEMBER]);

    // Editing a published announcement's text does not notify again.
    await asUser(REP, () => db.query("update public.club_announcements set title = 'Lab safety talk' where id = $1", [id]));
    assert.equal((await recipients(id)).length, 2);
  });

  it("never reaches students outside the club", async () => {
    const id = await announce("Members-only workshop", "published");
    assert.ok(!(await recipients(id)).includes(OUTSIDER));
  });

  it("requires the announcement on a club notification, and nothing else", async () => {
    await assert.rejects(
      db.query("insert into public.notifications (recipient_id, type) values ($1, 'club_announcement')", [MEMBER]),
      (error) => error.code === "23514",
    );
    const id = await announce("Another update", "published");
    await assert.rejects(
      db.query("insert into public.notifications (recipient_id, type, club_announcement_id, actor_id) values ($1, 'club_announcement', $2, $3)", [OUTSIDER, id, REP]),
      (error) => error.code === "23514",
    );
  });

  it("is a trigger only: students and visitors cannot call the function", async () => {
    for (const role of ["anon", "authenticated"]) {
      const { rows } = await db.query("select has_function_privilege($1, 'public.notify_club_announcement_members()', 'execute') as allowed", [role]);
      assert.equal(rows[0].allowed, false, role);
    }
  });

  it("goes when its announcement is deleted", async () => {
    const id = await announce("Short-lived news", "published");
    assert.equal((await recipients(id)).length, 2);
    await db.query("delete from public.club_announcements where id = $1", [id]);
    assert.deepEqual(await recipients(id), []);
  });
});
