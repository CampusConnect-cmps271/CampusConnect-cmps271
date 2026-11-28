import { AppShell } from "@/components/AppShell";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CourseUnavailable, getCourseDetail } from "./detail";
import { courseUrl } from "./references";
import { coursesUrl, type CourseFilters } from "./search";
import styles from "./courses.module.css";
import { ReviewSection } from "@/modules/reviews/ReviewSection";
import { RatingSection } from "@/modules/ratings/RatingSection";
import { ComparisonSelection, ComparisonToggle } from "./ComparisonSelection";
import { SemesterOfferings } from "./SemesterOfferings";

export async function CourseDetail({ code, filters }: { code: string; filters: CourseFilters }) {
  let detail;
  try {
    detail = await getCourseDetail(code);
  } catch (error) {
    if (!(error instanceof CourseUnavailable)) throw error;
    return <AppShell><main id="main-content" className={styles.page}>
      <Link href={coursesUrl(filters)}>← Back to courses</Link>
      <section className={`${styles.notice} ${styles.detailNotice}`} role="alert" aria-labelledby="course-error-title">
        <h1 id="course-error-title">Course couldn’t be loaded</h1>
        <p>The course information is temporarily unavailable. Please try again.</p>
        <a href={courseUrl(code, filters)}>Try again</a>
      </section>
    </main></AppShell>;
  }
  if (!detail) notFound();
  const { course, prerequisiteParts, references, linksUnavailable, hasUnresolvedReferences } = detail;

  return <AppShell><main id="main-content" className={styles.page}>
    <Link href={coursesUrl(filters)}>← Back to courses</Link>
    <header className={styles.header}>
      <p className={styles.eyebrow}>{course.code}</p>
      <h1>{course.name}</h1>
    </header>

    <nav className={styles.detailNavigation} aria-label="Course sections">
      <a className={styles.primaryAction} href="#course-offerings">View sections and times</a>
      <a href="#course-prerequisites">Prerequisites</a>
      <a href="#course-reviews">Ratings and reviews</a>
    </nav>

    <dl className={styles.courseFacts} aria-label="Course facts">
      <div><dt>Credits</dt><dd>{Number(course.credits)} {Number(course.credits) === 1 ? "credit" : "credits"}</dd></div>
      <div><dt>Department</dt><dd>
        <Link href={coursesUrl({ query: "", department: course.department, page: 1, compare: filters.compare, semester: filters.semester })}>{course.department}</Link>
      </dd></div>
      <div><dt>Prerequisites</dt><dd><a href="#course-prerequisites">{course.prerequisites.trim() ? "See listed requirements" : course.data_source === "resis" ? "Not verified" : "None listed"}</a></dd></div>
    </dl>
    {(filters.compare?.length ?? 0) > 0 && <ComparisonSelection filters={filters} />}
    <div className={styles.secondaryAction}><ComparisonToggle code={course.code} filters={filters} /></div>

    <div className={styles.detailSections}>
      <section id="course-description" className={styles.detailPanel} aria-labelledby="course-description-title">
        <h2 id="course-description-title">Course description</h2>
        <p className={styles.detailProse}>{course.description || "No course description has been supplied yet."}</p>
      </section>

      <section id="course-prerequisites" className={styles.detailPanel} aria-labelledby="course-prerequisites-title">
        <h2 id="course-prerequisites-title">Prerequisites</h2>
        {course.prerequisites.trim() ? <p className={styles.detailProse}>
          {prerequisiteParts.map((part, index) => {
            const referenced = part.code ? references.get(part.code) : undefined;
            return referenced ? <Link key={index} href={courseUrl(referenced.code, filters)} title={referenced.name}>
              {part.text}
            </Link> : part.text;
          })}
        </p> : <p>{course.data_source === "resis" ? "Catalogue prerequisites have not been verified for this newly imported course. Check the semester section rules below and AUB SIS." : "No prerequisites are listed in the catalogue."}</p>}
        <p className={styles.detailHint}>{course.data_source === "resis"
          ? "This course was added from Resis. Its current registration rules are listed by semester and section below."
          : "AUB catalogue requirements. See semester offerings for the registration rules supplied by Resis."}</p>
        {linksUnavailable ? <p className={styles.detailHint} role="status">Prerequisite links are temporarily unavailable. The catalogue requirements are shown above.</p>
          : hasUnresolvedReferences && <p className={styles.detailHint}>Some referenced courses are not available in this catalogue yet.</p>}
      </section>

      <SemesterOfferings courseId={course.id} semester={filters.semester} />

      <section id="course-reviews" className={styles.detailPanel} aria-labelledby="course-reviews-title">
        <h2 id="course-reviews-title">Ratings and reviews</h2>
        <RatingSection courseId={course.id} courseCode={course.code} />
        <ReviewSection courseId={course.id} />
      </section>
    </div>
  </main></AppShell>;
}
