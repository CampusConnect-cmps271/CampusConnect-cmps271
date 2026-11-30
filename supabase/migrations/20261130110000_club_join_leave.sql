-- SCRUM-308: students join and leave clubs themselves. Until now
-- club_memberships could only be read, so memberships existed only as
-- seeded data and the critical "join a club" journey had no feature.
--
-- A student may add or remove only their own row, only as a plain member,
-- and may join only a verified club, and not while suspended. Becoming a
-- representative, or removing one, still goes through administrators, so
-- a representative can't leave by accident and lose the club's management.
-- Joining is what puts a student on the club's announcement notifications
-- (20261129171500).
begin;

grant insert (club_id, user_id, role), delete on table public.club_memberships to authenticated;

create policy "Students join verified clubs as members"
on public.club_memberships for insert to authenticated
with check (
  user_id = (select auth.uid())
  and role = 'member'
  and not public.is_current_user_suspended()
  and exists (
    select 1
    from public.clubs c
    where c.id = club_memberships.club_id
      and c.verification_status = 'verified'
  )
);

create policy "Members leave clubs"
on public.club_memberships for delete to authenticated
using (user_id = (select auth.uid()) and role = 'member');

commit;
