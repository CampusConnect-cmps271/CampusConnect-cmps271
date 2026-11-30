-- SCRUM-308: a student who saved an event can still read it after its
-- organizer cancels it, so it stays in their saved list and on their calendar
-- marked "Cancelled", and its page opens. Before this, RLS hid it and it
-- vanished without notice. Drafts stay private, and the events list and
-- search still show published events only (they filter on status).
-- saved_events' own select policy doesn't read events, so this can't recurse.
begin;

create policy "Students see cancelled events they saved"
on public.events
for select
to authenticated
using (
  status = 'cancelled'
  and exists (
    select 1
    from public.saved_events s
    where s.event_id = events.id
      and s.student_id = (select auth.uid())
  )
);

commit;
