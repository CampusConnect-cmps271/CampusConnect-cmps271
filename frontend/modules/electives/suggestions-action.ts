"use server";
import { requireUser } from "@/modules/auth";
import { getSemesterSuggestions, type SemesterSuggestions } from "./offering-options";

/** Suggestions for the semester the student just picked; an empty set when they can't be read. */
export async function loadSemesterSuggestions(semesterId: string): Promise<SemesterSuggestions> {
  await requireUser();
  if (!/^\d{6}$/.test(semesterId)) return { instructors: [], attributes: [] };
  try {
    return await getSemesterSuggestions(semesterId);
  } catch {
    return { instructors: [], attributes: [] };
  }
}
