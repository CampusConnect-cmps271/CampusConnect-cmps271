/**
 * Public API of the performance module. Import from "@/modules/performance",
 * never from a file inside it.
 *
 * Server-only. One documented exception: instrumentation.ts imports
 * "./register-course-tracing" dynamically, so the Edge instrumentation bundle
 * and server start-up load only the tracing setup, not this whole barrel.
 */
export { attachCourseRequestId, traceCoursePhase } from "./course-tracing";
export { loadPerformance } from "./server";
export { databaseTimings, emptyDatabaseTimings, threshold, trackedDatabaseFetch } from "./tracking";
