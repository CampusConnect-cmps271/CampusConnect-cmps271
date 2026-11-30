import { notFound } from "next/navigation";
import { readPlan } from "./read-plan";

/**
 * Unknown ids and other students' plans (hidden by RLS) are real 404s. The
 * check sits here, above loading.tsx, because a notFound() after the loading
 * screen has started streaming answers 200.
 */
export default async function PlanLayout({ children, params }: LayoutProps<"/planner/[id]">) {
  const { id } = await params;
  if (!(await readPlan(id))) notFound();
  return children;
}
