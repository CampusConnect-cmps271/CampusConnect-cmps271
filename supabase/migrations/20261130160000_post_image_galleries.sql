-- Up to 10 images per post (20261130140000 allowed one), each with a small
-- thumbnail the browser makes, so the feed and a post's image grid load about
-- 50 KB per image instead of the full photo. No image description any more.
--
-- Uploads now go through the server only (it checks the bytes and limits how
-- many a student adds per hour, then stores them with the secret key), so
-- students lose the right to write to the bucket directly. They keep reading
-- their own folder and deleting from it (an image they remove before posting).
--
-- posts.image_path and image_alt are no longer written; their image is copied
-- here. They stay until the version of the app that reads them is gone.
begin;

create table public.post_images (
  post_id uuid not null references public.posts (id) on delete cascade,
  position smallint not null check (position between 0 and 9),
  path text not null unique,
  thumb_path text not null unique,
  created_at timestamptz not null default now(),
  primary key (post_id, position),
  constraint post_images_path_format check (
    path ~ '^[0-9a-f-]{36}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
  ),
  -- The thumbnail sits next to its image: <id>.thumb.<ext>, or the image
  -- itself for one posted before thumbnails existed.
  constraint post_images_thumb_format check (
    thumb_path = path
    or (
      split_part(thumb_path, '/', 1) = split_part(path, '/', 1)
      and thumb_path ~ '^[0-9a-f-]{36}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.thumb\.(jpg|png|webp)$'
    )
  )
);

alter table public.post_images enable row level security;

-- New tables are granted to anon and authenticated by default on Supabase.
revoke all on table public.post_images from anon, authenticated;
grant select, insert on table public.post_images to authenticated;

-- posts' own RLS applies inside: deleted posts, and a suspended student's
-- posts, hide their images too.
create policy "Students see the images of posts they can see"
on public.post_images
for select
to authenticated
using (exists (select 1 from public.posts p where p.id = post_images.post_id));

create policy "Authors add their own images to their posts"
on public.post_images
for insert
to authenticated
with check (
  split_part(path, '/', 1) = (select auth.uid())::text
  and split_part(thumb_path, '/', 1) = (select auth.uid())::text
  and not public.is_current_user_suspended()
  and exists (
    select 1
    from public.posts p
    where p.id = post_images.post_id
      and p.author_id = (select auth.uid())
      and p.status = 'published'
  )
);

insert into public.post_images (post_id, position, path, thumb_path)
select id, 0, image_path, image_path
from public.posts
where image_path is not null;

-- A post and its images in one request, all or nothing, as the signed-in
-- student (RLS applies to both inserts).
create function public.create_post_with_images(
  p_title text, p_body text, p_category text, p_paths text[], p_thumb_paths text[]
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_post uuid;
begin
  if coalesce(cardinality(p_paths), 0) not between 1 and 10
    or cardinality(p_thumb_paths) is distinct from cardinality(p_paths)
  then
    raise exception 'A post takes 1 to 10 images, each with a thumbnail' using errcode = '22023';
  end if;

  insert into public.posts (author_id, title, body, category)
  values ((select auth.uid()), p_title, p_body, p_category)
  returning id into new_post;

  insert into public.post_images (post_id, position, path, thumb_path)
  select new_post, (i - 1)::smallint, p_paths[i], p_thumb_paths[i]
  from generate_subscripts(p_paths, 1) as i;

  return new_post;
end;
$$;

revoke all on function public.create_post_with_images(text, text, text, text[], text[]) from public, anon;
grant execute on function public.create_post_with_images(text, text, text, text[], text[]) to authenticated;

drop policy "Students upload post images to their own folder" on storage.objects;

drop policy "Students see images of posts they can see" on storage.objects;
create policy "Students see images of posts they can see"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'post-images'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (
      select 1
      from public.post_images i
      join public.posts p on p.id = i.post_id
      where (i.path = objects.name or i.thumb_path = objects.name)
        and (
          p.status = 'published'
          or (select public.current_user_role()) in ('moderator', 'administrator')
        )
    )
  )
);

-- The campus feed (20261130140000), with each post's first thumbnail and how
-- many images it has in place of image_path.
create or replace function public.get_campus_feed_page(
  p_page integer default 1, p_sort text default 'newest', p_category text default ''
)
returns jsonb language plpgsql stable security invoker set search_path = ''
as $$
declare chosen_category text;
begin
  if p_page is null or p_page < 1 or p_page > 100 or length(p_category)>200 then
    raise exception 'Invalid feed filters' using errcode = '22023';
  end if;
  select c.name into chosen_category from public.categories c where c.name=p_category limit 1;
  return (
    with ranked as materialized (
      select r.* from public.get_ranked_feed_posts(
        p_page,20,case when p_sort='top' then 'top' else 'newest' end,chosen_category
      ) with ordinality r
    )
    select jsonb_build_object(
      'categories',coalesce((select jsonb_agg(c.name order by c.id) from public.categories c),'[]'::jsonb),
      'selectedCategory',coalesce(chosen_category,''),
      'hasMore',exists(select 1 from ranked where ordinality>20),
      'posts',coalesce((select jsonb_agg(jsonb_build_object(
        'id',r.id,'author_id',r.author_id,'title',r.title,'body',r.body,
        'category',r.category,'created_at',r.created_at,'edited_at',r.edited_at,
        'upvote_count',r.upvote_count,
        'comment_count',(select count(*) from public.post_comments c where c.post_id=r.id),
        'cover_path',(select i.thumb_path from public.post_images i where i.post_id=r.id order by i.position limit 1),
        'image_count',(select count(*) from public.post_images i where i.post_id=r.id)
      ) order by r.ordinality) from ranked r where r.ordinality<=20),'[]'::jsonb)
    )
  );
end;
$$;
revoke all on function public.get_campus_feed_page(integer,text,text) from public, anon;
grant execute on function public.get_campus_feed_page(integer,text,text) to authenticated;

notify pgrst, 'reload schema';
commit;
