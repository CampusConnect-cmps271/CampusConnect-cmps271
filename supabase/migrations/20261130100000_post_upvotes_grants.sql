-- SCRUM-308: post_upvotes kept Supabase's default grants, because
-- 20261011170000 granted on top of them without revoking first. Signed-out
-- visitors (anon) held every privilege, and students also held update,
-- truncate, references and trigger. RLS kept them out; now the grants match:
-- students select, insert and delete (each still limited by RLS), anon nothing.
begin;

revoke all on table public.post_upvotes from anon, authenticated;
grant select, insert, delete on table public.post_upvotes to authenticated;

commit;
