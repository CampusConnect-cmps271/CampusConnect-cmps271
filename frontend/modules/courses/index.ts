/**
 * Public API of the courses module. Import from "@/modules/courses", never
 * from a file inside it.
 *
 * Note: this barrel re-exports server-only code, so a Client Component must
 * not import it. Client Components import "@/modules/courses/client" instead.
 */
export { CourseCatalogue } from "./CourseCatalogue";
export { CourseComparison } from "./CourseComparison";
export { ComparisonSelection } from "./ComparisonSelection";
export { CourseDetail } from "./CourseDetail";
export { CourseLoading } from "./CourseLoading";
export { meetingDuration, SectionConnections } from "./SectionConnections";
export { invalidateSharedCourseCatalogue } from "./catalogue-cache";
export { parseComparisonSelection } from "./codes";
export { courseUrl, normalizeCourseCode } from "./references";
export { coursesUrl, parseCourseFilters, type CourseSearchParams } from "./search";
export {
  getImportedSemesters,
  type CourseSection,
  type ImportedSemester,
  type SemesterOffering,
} from "./semesters";
