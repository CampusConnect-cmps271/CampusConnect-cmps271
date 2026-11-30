-- SCRUM-303 follow-up: the planner and the calendar become two windows.
--
-- Planning a semester no longer touches the student's real calendar. The
-- calendar holds the student's own items (an exam, a meeting, anything), the
-- events they are going to, and the classes of semester plans they have
-- committed to it. Committing copies the plan's class times; changing the
-- plan afterwards leaves the calendar alone until the student commits again.
--
-- Depends on 20261031140841_planner_semester_plans.sql,
-- 20261031221500_planner_calendar_items.sql and
-- 20261116161014_planner_resis_sections.sql. Everything here is typed or
-- chosen by the student; the term dates come from their plan, which takes
-- them from AUB's academic calendar.
begin;

-- The student's own items, now on their calendar rather than in a plan.
create table public.calendar_items (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  title text not null,
  -- A Beirut calendar date.
  on_date date not null,
  -- Minutes after Beirut midnight; both null for an all-day item.
  start_minute integer check (start_minute between 0 and 1439),
  end_minute integer check (end_minute between 1 and 1440),
  -- Optional: the course it belongs to, e.g. a midterm, by its code.
  course_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint calendar_items_title_valid check (char_length(btrim(title)) between 1 and 120),
  constraint calendar_items_date_valid check (on_date between date '2025-01-01' and date '2036-12-31'),
  constraint calendar_items_times_valid check (
    (start_minute is null and end_minute is null)
    or (start_minute is not null and end_minute is not null and end_minute > start_minute)
  ),
  constraint calendar_items_course_valid check (course_code is null or char_length(course_code) between 1 and 20)
);

create index calendar_items_student_date_idx on public.calendar_items (student_id, on_date);

-- Class times copied from a committed semester plan: one row per weekly
-- meeting, with the term's first and last day of classes, so the calendar
-- shows them only between those dates.
create table public.calendar_classes (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  term text not null,
  starts_on date not null,
  ends_on date not null,
  -- The plan it was copied from; the copy stays if the plan is deleted.
  plan_id uuid references public.semester_plans(id) on delete set null,
  course_code text not null,
  course_name text not null default '',
  section text,
  crn text,
  -- ISO weekday: 1 = Monday ... 7 = Sunday.
  weekday smallint not null check (weekday between 1 and 7),
  start_minute integer not null check (start_minute between 0 and 1439),
  end_minute integer not null check (end_minute between 1 and 1440),
  timezone text not null default 'Asia/Beirut',
  source text not null default 'resis' check (source in ('manual', 'resis')),
  committed_at timestamptz not null default now(),

  constraint calendar_classes_term_valid check (term ~ '^(Fall|Spring|Summer) 20(2[5-9]|3[0-5])$'),
  constraint calendar_classes_dates_valid check (ends_on > starts_on and ends_on - starts_on <= 200),
  constraint calendar_classes_times_valid check (end_minute > start_minute),
  constraint calendar_classes_text_valid check (
    char_length(course_code) between 1 and 20
    and char_length(course_name) <= 200
    and (section is null or char_length(section) <= 10)
    and (crn is null or char_length(crn) <= 10)
    and char_length(timezone) between 1 and 64
  )
);

create index calendar_classes_student_term_idx on public.calendar_classes (student_id, term);
create index calendar_classes_plan_idx on public.calendar_classes (plan_id);

comment on table public.calendar_items is
  'A student''s own dated calendar items. Typed by the student, not AUB data.';
comment on table public.calendar_classes is
  'Class times a student copied from a semester plan into their calendar.';

-- Items a student already added to their plans move to their calendar, with
-- the same ids. plan_items stays until the code that reads it is gone.
insert into public.calendar_items (id, student_id, title, on_date, start_minute, end_minute, course_code, created_at, updated_at)
select i.id, p.student_id, i.title, i.on_date, i.start_minute, i.end_minute, left(c.code, 20), i.created_at, i.updated_at
from public.plan_items as i
join public.semester_plans as p on p.id = i.plan_id
left join public.plan_courses as pc on pc.id = i.plan_course_id
left join public.courses as c on c.id = pc.course_id
where i.on_date between date '2025-01-01' and date '2036-12-31'
on conflict (id) do nothing;

-- At most 500 items a student, and updated_at kept.
create function public.calendar_check_item()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtextextended('calendar.items:' || new.student_id::text, 0));
    if (select count(*) from public.calendar_items i where i.student_id = new.student_id) >= 500 then
      raise exception 'A calendar can hold at most 500 items'
        using errcode = '54000';
    end if;
  else
    new.updated_at := now();
  end if;
  return new;
end;
$$;

create trigger calendar_items_check
before insert or update on public.calendar_items
for each row execute function public.calendar_check_item();

-- Copies a plan's classes into the student's calendar, replacing what an
-- earlier commit of the same term put there. The term and its dates come
-- from the plan; the rows are the plan's meetings as the app read them.
-- Runs as the caller, so RLS keeps it to the student's own plan and rows.
create function public.commit_plan_to_calendar(target_plan uuid, classes jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  plan_record record;
  added integer;
begin
  select p.id, p.term, p.starts_on, p.ends_on
    into plan_record
  from public.semester_plans as p
  where p.id = target_plan;

  if not found then
    raise exception 'Semester plan not found'
      using errcode = 'P0002';
  end if;

  if jsonb_typeof(classes) is distinct from 'array' or jsonb_array_length(classes) > 200 then
    raise exception 'Up to 200 class times can be committed'
      using errcode = '22023';
  end if;

  delete from public.calendar_classes as cc
  where cc.student_id = (select auth.uid())
    and cc.term = plan_record.term;

  insert into public.calendar_classes
    (term, starts_on, ends_on, plan_id, course_code, course_name, section, crn, weekday, start_minute, end_minute, timezone, source)
  select plan_record.term, plan_record.starts_on, plan_record.ends_on, plan_record.id,
         x.course_code, coalesce(x.course_name, ''), x.section, x.crn, x.weekday, x.start_minute, x.end_minute,
         coalesce(x.timezone, 'Asia/Beirut'), coalesce(x.source, 'resis')
  from jsonb_to_recordset(classes) as x(
    course_code text, course_name text, section text, crn text,
    weekday smallint, start_minute integer, end_minute integer, timezone text, source text
  );

  get diagnostics added = row_count;
  return added;
end;
$$;

-- Row-level security: a student sees and changes only their own rows.
alter table public.calendar_items enable row level security;
alter table public.calendar_classes enable row level security;

create policy "Students read their own calendar items"
on public.calendar_items for select to authenticated
using (student_id = (select auth.uid()));

create policy "Students add their own calendar items"
on public.calendar_items for insert to authenticated
with check (student_id = (select auth.uid()));

create policy "Students edit their own calendar items"
on public.calendar_items for update to authenticated
using (student_id = (select auth.uid()))
with check (student_id = (select auth.uid()));

create policy "Students remove their own calendar items"
on public.calendar_items for delete to authenticated
using (student_id = (select auth.uid()));

create policy "Students read their own calendar classes"
on public.calendar_classes for select to authenticated
using (student_id = (select auth.uid()));

create policy "Students add their own calendar classes"
on public.calendar_classes for insert to authenticated
with check (student_id = (select auth.uid()));

create policy "Students remove their own calendar classes"
on public.calendar_classes for delete to authenticated
using (student_id = (select auth.uid()));

-- Grants. Revoke Supabase's broad defaults first. Column grants keep
-- student_id fixed; committed classes are never edited, only replaced.
revoke all on public.calendar_items, public.calendar_classes
  from public, anon, authenticated, service_role;

grant select, delete on public.calendar_items to authenticated;
grant insert (title, on_date, start_minute, end_minute, course_code) on public.calendar_items to authenticated;
grant update (title, on_date, start_minute, end_minute, course_code) on public.calendar_items to authenticated;

grant select, delete on public.calendar_classes to authenticated;
grant insert (term, starts_on, ends_on, plan_id, course_code, course_name, section, crn, weekday, start_minute, end_minute, timezone, source)
  on public.calendar_classes to authenticated;

revoke all on function public.calendar_check_item() from public, anon, authenticated, service_role;
revoke all on function public.commit_plan_to_calendar(uuid, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.commit_plan_to_calendar(uuid, jsonb) to authenticated;

notify pgrst, 'reload schema';
commit;
