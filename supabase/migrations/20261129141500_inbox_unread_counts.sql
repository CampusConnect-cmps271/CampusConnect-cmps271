-- SCRUM-304: the inbox says how many messages are unread in each
-- conversation ("2 unread"), not only whether any are.
--
-- list_my_conversations gains unread_count: the other student's messages
-- newer than the caller's read marker, as the unread flag already counts
-- them. The flag stays, so the code already deployed keeps working until the
-- app that reads the count is merged. A new output column means dropping the
-- function and creating it again; both happen in this transaction, so callers
-- never see it missing. Still SECURITY INVOKER: RLS on conversations,
-- conversation_reads and messages decides what the caller sees.
begin;

drop function public.list_my_conversations();

create function public.list_my_conversations()
returns table (
  conversation_id uuid,
  other_user_id uuid,
  other_user_name text,
  last_message_preview text,
  last_message_at timestamptz,
  unread boolean,
  unread_count integer
)
language sql
stable
set search_path = ''
as $$
  select
    c.id,
    other.id,
    other.full_name,
    last_message.preview,
    c.last_message_at,
    unread.count > 0,
    unread.count
  from public.conversations as c
  join public.profiles as other
    on other.id = case
      when c.student_a = (select auth.uid()) then c.student_b
      else c.student_a
    end
  left join public.conversation_reads as r
    on r.conversation_id = c.id
   and r.user_id = (select auth.uid())
  cross join lateral (
    select left(btrim(regexp_replace(m.body, '\s+', ' ', 'g')), 100) as preview
    from public.messages as m
    where m.conversation_id = c.id
    order by m.created_at desc, m.id desc
    limit 1
  ) as last_message
  -- messages_conversation_created_idx covers this range.
  cross join lateral (
    select count(*)::integer as count
    from public.messages as m
    where m.conversation_id = c.id
      and m.sender_id <> (select auth.uid())
      and m.created_at > coalesce(r.last_read_at, '-infinity')
  ) as unread
  where (select auth.uid()) in (c.student_a, c.student_b)
  order by c.last_message_at desc, c.id;
$$;

-- New functions are granted to anon and authenticated by default on Supabase.
revoke all on function public.list_my_conversations()
from public, anon, authenticated;

grant execute on function public.list_my_conversations() to authenticated;

commit;
