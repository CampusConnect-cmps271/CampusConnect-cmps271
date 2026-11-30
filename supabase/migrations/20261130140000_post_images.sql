-- Post images: a post may carry one image, kept in the private "post-images"
-- Storage bucket at <author id>/<random id>.<jpg|png|webp>. The app shrinks
-- the photo in the browser first (which also drops the location phones store
-- in photos), checks it on the server, uploads it as the student, and shows it
-- through signed links that expire.
--
-- An image is visible exactly when its post is: posts' own RLS applies inside
-- the read policy below, so deleted posts and suspended students' posts hide
-- their images too, and a removed post's image is left to its author and the
-- moderators. Signed-out visitors (anon) get nothing.
begin;

-- The bucket enforces the type and size itself, whatever sends the file.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-images', 'post-images', false, 2097152, array['image/jpeg', 'image/png', 'image/webp']);

alter table public.posts
  add column image_path text,
  add column image_alt text,
  -- Only a file in the author's own folder, so nobody attaches another
  -- student's image (and through it, reads it).
  add constraint posts_image_path_own_folder check (
    image_path is null
    or (
      split_part(image_path, '/', 1) = author_id::text
      and image_path ~ '^[0-9a-f-]{36}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
    )
  ),
  add constraint posts_image_alt_length check (
    image_alt is null
    or (image_path is not null and char_length(trim(image_alt)) between 1 and 200)
  );

-- One post per image, and the lookup the read policy makes.
create unique index posts_image_path_key on public.posts (image_path) where image_path is not null;

create policy "Students upload post images to their own folder"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'post-images'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and not public.is_current_user_suspended()
);

-- Their own uploads (the app removes one if the post then fails), and the
-- image of any post they can see that is published; moderators see all.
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
      from public.posts p
      where p.image_path = objects.name
        and (
          p.status = 'published'
          or (select public.current_user_role()) in ('moderator', 'administrator')
        )
    )
  )
);

create policy "Students delete their own post images"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'post-images'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

-- The campus feed (20261125164302) as it was, plus each post's image_path,
-- so the feed can show a thumbnail.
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
        'image_path',(select p.image_path from public.posts p where p.id=r.id)
      ) order by r.ordinality) from ranked r where r.ordinality<=20),'[]'::jsonb)
    )
  );
end;
$$;
revoke all on function public.get_campus_feed_page(integer,text,text) from public, anon;
grant execute on function public.get_campus_feed_page(integer,text,text) to authenticated;

notify pgrst, 'reload schema';
commit;
