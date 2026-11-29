import { notFound } from "next/navigation";
import { isGone, readPost } from "./read-post";

/**
 * A post that doesn't exist, was deleted, or is hidden from this student is
 * a real 404. The check sits here, above (post)/loading.tsx, because a
 * notFound() after the loading screen has started streaming answers 200.
 */
export default async function PostLayout({ children, params }: LayoutProps<"/posts/[id]">) {
  const { id } = await params;
  const { post, error } = await readPost(id);
  if (error || isGone(post)) notFound();
  return children;
}
