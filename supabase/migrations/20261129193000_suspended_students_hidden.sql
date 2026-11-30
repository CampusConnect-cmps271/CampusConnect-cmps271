-- SCRUM-305: a suspended student is out of sight while the suspension lasts.
--
-- Their posts disappear for other students and come back by themselves when
-- the suspension ends or is lifted: nothing is deleted or changed. The
-- student still sees their own posts, and moderators and administrators see
-- everything, so reports can still be reviewed. Comments stay.
--
-- Nobody can start a conversation with a suspended student or send them a
-- message, and they can't message anyone. They can't sign in while
-- suspended, but a session that began earlier still holds a token.
--
-- user_suspensions is readable by administrators only, so a policy can't
-- look at it directly. is_user_suspended() reads it as its owner and answers
-- only yes or no. Students may call it (the app uses it to leave out the
-- Message button), and it tells them no more than a missing post already does.
begin;

create or replace function public.is_user_suspended(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_suspensions
    where user_id = target
      and lifted_at is null
      and (suspended_until is null or suspended_until > now())
  );
$$;

-- New functions are granted to anon and authenticated by default on Supabase.
revoke all on function public.is_user_suspended(uuid)
from public, anon, authenticated;

grant execute on function public.is_user_suspended(uuid) to authenticated;

-- The rules of 20261018123712_sprint2_moderation.sql, plus: not while the
-- author is suspended, unless you wrote it or you moderate.
drop policy "Students can read visible posts" on public.posts;

create policy "Students can read visible posts"
on public.posts
for select
to authenticated
using (
  author_id = (select auth.uid())
  or (
    status in ('published', 'removed')
    and (
      not public.is_user_suspended(author_id)
      or (select public.current_user_role()) in ('moderator', 'administrator')
    )
  )
);

-- As in 20261018160000_create_messaging.sql, with the suspension check its
-- comment left for later. 42501, like a refused sign-in: the app says "You
-- can't message this student."
create or replace function public.start_conversation(other_user uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  first_student uuid;
  second_student uuid;
  result_id uuid;
begin
  if me is null then
    raise exception 'Sign in to send messages'
      using errcode = '42501';
  end if;

  if other_user is null or other_user = me then
    raise exception 'You cannot start a conversation with yourself'
      using errcode = '22023';
  end if;

  if not exists (select 1 from public.profiles where id = other_user) then
    raise exception 'No student has that id'
      using errcode = 'P0002';
  end if;

  if public.is_user_suspended(me) or public.is_user_suspended(other_user) then
    raise exception 'This student can''t be messaged right now'
      using errcode = '42501';
  end if;

  first_student := least(me, other_user);
  second_student := greatest(me, other_user);

  insert into public.conversations (student_a, student_b)
  values (first_student, second_student)
  on conflict (student_a, student_b) do nothing
  returning id into result_id;

  if result_id is not null then
    insert into public.conversation_reads (conversation_id, user_id)
    values (result_id, first_student), (result_id, second_student);

    return result_id;
  end if;

  select c.id
  into result_id
  from public.conversations as c
  where c.student_a = first_student
    and c.student_b = second_student;

  return result_id;
end;
$$;

revoke all on function public.start_conversation(uuid)
from public, anon, authenticated;

grant execute on function public.start_conversation(uuid) to authenticated;

-- On top of "Participants can send messages as themselves": a conversation
-- that already exists goes quiet while either student is suspended.
create policy "No messages to or from a suspended student"
on public.messages
as restrictive
for insert
to authenticated
with check (
  not public.is_user_suspended((select auth.uid()))
  and not exists (
    select 1
    from public.conversations as c
    where c.id = messages.conversation_id
      and public.is_user_suspended(
        case when c.student_a = (select auth.uid()) then c.student_b else c.student_a end
      )
  )
);

commit;
