import "server-only";
import { requireUser } from "@/modules/auth";
import { createClient } from "@/lib/supabase/server";
import { getImportedSemesters, type ImportedSemester } from "@/modules/courses/semesters";

/** What the page needs up front: the semesters. Instructor and attribute suggestions load per semester, on demand. */
export type OfferingOptions = { semesters: ImportedSemester[]; unavailable?: boolean };
export type SemesterSuggestions = { instructors: string[]; attributes: string[] };

export async function getOfferingOptions(): Promise<OfferingOptions> {
  await requireUser();
  try {
    return { semesters: await getImportedSemesters() };
  } catch { return { semesters: [], unavailable: true }; }
}

/** Instructor and attribute suggestions for one semester, read only when the student picks it. */
export async function getSemesterSuggestions(semesterId: string): Promise<SemesterSuggestions> {
  await requireUser();
  const client = await createClient();
  const instructors = new Set<string>();
  const attributes = new Set<string>();
  for (let start = 0; ; start += 1000) {
    const { data, error } = await client.from("course_semester_catalogue").select("instructors,attributes")
      .eq("semester_id", semesterId).order("id").range(start, start + 999);
    if (error) throw error;
    for (const row of data ?? []) {
      for (const name of row.instructors ?? []) if (name !== "TBA") instructors.add(name);
      for (const name of row.attributes ?? []) attributes.add(name);
    }
    if ((data ?? []).length < 1000) break;
  }
  return { instructors: [...instructors].sort(), attributes: [...attributes].sort() };
}
