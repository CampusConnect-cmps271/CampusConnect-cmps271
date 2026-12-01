import { notFound } from "next/navigation";
import { getClubBySlug } from "@/modules/clubs";

/**
 * An unknown club is a real 404. The check sits here, above loading.tsx,
 * because a notFound() after the loading screen has started streaming
 * answers 200. The page reads the same cached row.
 */
export default async function ClubProfileLayout({ children, params }: LayoutProps<"/clubs/[slug]">) {
  const { slug } = await params;
  if (!(await getClubBySlug(slug))) notFound();
  return children;
}
