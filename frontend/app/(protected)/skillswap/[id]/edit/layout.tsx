import { notFound } from "next/navigation";
import { getSkillSwapForEdit } from "@/modules/skillswap";

/**
 * Only the author's published SkillSwap posts can be edited; anything else
 * is a real 404. The check sits here, above loading.tsx, because a notFound()
 * after the loading screen has started streaming would answer 200 (SCRUM-304).
 * The page reads the same cached row.
 */
export default async function EditSkillSwapLayout({ children, params }: LayoutProps<"/skillswap/[id]/edit">) {
  const { id } = await params;
  if (!(await getSkillSwapForEdit(id))) notFound();
  return children;
}
