/**
 * Client-safe entry of the courses module: "@/modules/courses/client".
 *
 * The main barrel re-exports server-only code, so Client Components import
 * from here. Only add exports that are safe in a browser bundle.
 */
export { meetingDuration, SectionConnections } from "./SectionConnections";
