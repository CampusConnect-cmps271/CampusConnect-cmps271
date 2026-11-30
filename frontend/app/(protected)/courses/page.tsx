import { BackLink } from "@/modules/navigation/client";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { COURSE_REQUEST_ID_HEADER, courseTracingEnabled } from "@/lib/course-trace-config";
import { attachCourseRequestId, traceCoursePhase } from "@/modules/performance";
import { requireUser } from "@/modules/auth";
import { CourseCatalogue } from "@/modules/courses";
import { parseCourseFilters, type CourseSearchParams } from "@/modules/courses";
import styles from "@/modules/courses/catalogue.module.css";

export const metadata: Metadata = { title: "Courses · CampusConnect" };

export default async function CoursesPage({ searchParams }: { searchParams: Promise<CourseSearchParams> }) {
  if (courseTracingEnabled()) attachCourseRequestId((await headers()).get(COURSE_REQUEST_ID_HEADER));
  await traceCoursePhase("page_auth", requireUser);
  const filters = parseCourseFilters(await searchParams);
  return <div className={styles.root} data-warm-page data-wide-page data-back-bubble>
    <main id="main-content" className={styles.page}>
      <BackLink href="/home" aria-label="Campus home" title="Campus home" className={styles.backBubble}>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M19 12H5M11 6l-6 6 6 6" />
        </svg>
      </BackLink>
      <div className={styles.intro}>
        <h1 className={styles.heading}>Course catalogue</h1>
      </div>
      <CourseCatalogue filters={filters} />
    </main>
  </div>;
}
