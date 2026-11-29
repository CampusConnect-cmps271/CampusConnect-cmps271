-- SCRUM-304: club notifications. When a club publishes an announcement, its
-- members are notified, and the notification opens that announcement.
--
-- One new type, club_announcement, with one new link column. The club's name
-- and the announcement's title are read by the app through RLS, so a removed
-- announcement or a club the student can no longer see is never quoted. The
-- author is not notified of their own announcement, and a student is notified
-- once per announcement, even if it is unpublished and published again.
begin;

alter table public.notifications
add column club_announcement_id uuid
references public.club_announcements(id) on delete cascade;

create index notifications_club_announcement_id_idx
on public.notifications (club_announcement_id);

create unique index notifications_club_announcement_unique_idx
on public.notifications (recipient_id, club_announcement_id)
where type = 'club_announcement';

alter table public.notifications
drop constraint notifications_type_check;

alter table public.notifications
add constraint notifications_type_check
check (
  type in (
    'message',
    'post_comment',
    'comment_reply',
    'content_removed',
    'event_reminder',
    'club_announcement'
  )
);

-- The rules of 20261030220000_event_reminder_delivery.sql, plus the new type.
alter table public.notifications
drop constraint notifications_links_check;

alter table public.notifications
add constraint notifications_links_check
check (
  case type
    when 'message' then
      actor_id is not null
      and conversation_id is not null

    when 'post_comment' then
      actor_id is not null
      and post_id is not null
      and comment_id is not null

    when 'comment_reply' then
      actor_id is not null
      and post_id is not null
      and comment_id is not null

    when 'content_removed' then
      post_id is not null
      or comment_id is not null

    when 'event_reminder' then
      event_id is not null
      and event_remind_at is not null
      and actor_id is null
      and conversation_id is null
      and post_id is null
      and comment_id is null

    when 'club_announcement' then
      club_announcement_id is not null
      and actor_id is null
      and conversation_id is null
      and post_id is null
      and comment_id is null
      and event_id is null

    else false
  end
);

-- Runs as its owner: notifications have no insert policy, and a student
-- publishing for their club cannot read the other members' memberships.
create or replace function public.notify_club_announcement_members()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'published'
     and (tg_op = 'INSERT' or old.status is distinct from 'published') then
    insert into public.notifications (recipient_id, type, club_announcement_id, created_at)
    select membership.user_id, 'club_announcement', new.id, coalesce(new.published_at, now())
    from public.club_memberships as membership
    where membership.club_id = new.club_id
      and membership.user_id <> new.author_id
    on conflict (recipient_id, club_announcement_id) where type = 'club_announcement'
    do nothing;
  end if;

  return null;
end;
$$;

-- Only the trigger calls it.
revoke all on function public.notify_club_announcement_members()
from public, anon, authenticated;

create trigger club_announcements_notify_members
after insert or update of status on public.club_announcements
for each row
execute function public.notify_club_announcement_members();

commit;
