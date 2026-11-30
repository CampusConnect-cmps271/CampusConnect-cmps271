import "server-only";
import { cache } from "react";
import { getMyPlan } from "@/modules/planner";

/**
 * The student's plan at /planner/[id], memoised per request: layout.tsx checks
 * it before the loading screen starts, and the page reads the same row.
 */
export const readPlan = cache(getMyPlan);
