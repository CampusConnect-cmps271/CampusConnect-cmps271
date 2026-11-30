import { notFound } from "next/navigation";
import { getProfile } from "@/modules/profiles";

/**
 * An unknown student is a real 404. The check sits here, above this folder's
 * loading screen, because a notFound() after the loading screen has started
 * streaming answers 200. The read is the page's own (React cache), so it costs
 * no extra query.
 */
export default async function StudentProfileLayout({ children, params }: LayoutProps<"/profile/[id]">) {
  const { id } = await params;
  if (!(await getProfile(id))) notFound();
  return children;
}
