import { Fragment } from "react";
import { Search } from "lucide-react";
import Link from "next/link";
import { traceCoursePhase } from "@/modules/performance";
import { withSentrySpan } from "@/modules/sentry";
import { CatalogueUnavailable, getCourseCatalogue, type Course } from "./catalogue";
import { COURSES_PER_PAGE, COURSE_RANGE_FILTERS, coursesUrl, type CourseFilters } from "./search";
import styles from "./catalogue.module.css";
import { courseUrl } from "./references";
import { formatRating, getCourseRatings, MIN_RATING_REVIEWS, type RatingSummaryData as RatingSummary } from "@/modules/ratings";
import { CourseFilterForm } from "./CourseFilterForm";
import { MAX_COMPARISON_COURSES } from "./codes";
import { comparisonUrl, toggleComparison } from "./comparison";

/** One line of ratings: the design's difficulty and workload, plus the other averages and the review count. */
function ratingParts(summary: RatingSummary | undefined) {
  if (!summary || summary.status === "unavailable") {
    return { difficulty: "—", workload: "—", more: "Ratings are temporarily unavailable. Refresh to try again." };
  }
  const reviews = `${summary.reviewCount.toLocaleString("en-US")} ${summary.reviewCount === 1 ? "review" : "reviews"}`;
  if (summary.status === "insufficient") {
    return { difficulty: "—", workload: "—", more: `${reviews} · Not enough reviews yet. Averages appear after ${MIN_RATING_REVIEWS} reviews.` };
  }
  const { averages } = summary;
  return {
    difficulty: formatRating(averages.average_difficulty),
    workload: formatRating(averages.average_workload),
    more: `Usefulness ${formatRating(averages.average_usefulness)} / 5 · Overall experience ${formatRating(averages.average_overall)} / 5 · ${reviews}`,
  };
}

export async function CourseCatalogue({ filters }: { filters: CourseFilters }) {
  // Authentication redirects must escape this catch, rather than becoming
  // a misleading database error (the page calls requireUser before rendering).
  const result = await traceCoursePhase("catalogue_load", () => withSentrySpan("courses.catalogue", "db.query", () => getCourseCatalogue(filters))).then(
    (data) => ({ data, failed: false as const }),
    (error: unknown) => {
      if (error instanceof CatalogueUnavailable) {
        return { data: null, failed: true as const };
      }
      throw error;
    },
  );
  if (result.failed) return (
    <section className={styles.alert} role="alert" aria-labelledby="courses-error-title">
      <h2 id="courses-error-title">Courses couldn’t be loaded</h2>
      <p>The catalogue is temporarily unavailable. Please try again.</p>
      <a href={coursesUrl(filters)}>Try again</a>
    </section>
  );
  const { courses, departments, semesters, total, page, pages, filterError } = result.data;
  const ratings = result.data.ratings ?? await traceCoursePhase("ratings_load", () => getCourseRatings(courses.map((course) => course.id)));

  const compare = filters.compare ?? [];
  const activeRanges = COURSE_RANGE_FILTERS.reduce(
    (count, range) => count + Number(filters[range.minimum] !== undefined) + Number(filters[range.maximum] !== undefined), 0);
  const clearHref = coursesUrl({ query: "", department: "", page: 1, compare: filters.compare });
  const dirty = Boolean(filters.query || filters.department || filters.semester) || activeRanges > 0;
  return <>
    <CourseFilterForm key={coursesUrl(filters)} className={styles.form}>
      <input type="checkbox" id="course-more-filters" className={styles.toggle}
        defaultChecked={activeRanges > 0} aria-label="Show advanced filters" />
      {filters.compare?.map((code) => <input key={code} type="hidden" name="compare" value={code} />)}
      <div className={styles.row}>
        <input id="course-search" name="q" type="search" dir="auto" maxLength={120} aria-label="Course name or code"
          defaultValue={filters.query} placeholder="e.g. CMPS 240 or mathematics"
          className={`${styles.input} ${styles.search}`} />
        <button type="submit" aria-label="Search courses" title="Search courses"
          className={`${styles.pill} ${styles.primary} ${styles.btn}`}><Search size={18} strokeWidth={1.8} aria-hidden="true" /></button>
      </div>
      <div className={styles.rowEnd}>
        <label className={styles.field} htmlFor="course-semester">Semester
          <select id="course-semester" name="semester" defaultValue={filters.semester ?? ""} className={styles.select}>
            <option value="">All catalogue courses</option>
            {filters.semester && !semesters.some((s) => s.id === filters.semester) &&
              <option value={filters.semester}>Semester {filters.semester} (not imported)</option>}
            {semesters.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label className={styles.field} htmlFor="course-department">Department
          <select id="course-department" name="department" defaultValue={filters.department} className={styles.select}>
            <option value="">All departments</option>
            {filters.department && !departments.includes(filters.department) &&
              <option value={filters.department}>{filters.department} (unavailable)</option>}
            {departments.map((department) => <option key={department}>{department}</option>)}
          </select>
        </label>
        <label htmlFor="course-more-filters" className={`${styles.pill} ${styles.soft} ${styles.moreButton}`}>
          Advanced{activeRanges > 0 ? ` (${activeRanges})` : ""}
        </label>
      </div>
      <div className={styles.panel}>
        <div className={styles.ranges}>
          {COURSE_RANGE_FILTERS.map((range) => <fieldset key={range.name} className={styles.range}>
            <legend>{range.name === "Credits" ? "Credits" : `${range.name} (out of 5)`}</legend>
            <div className={styles.rangeInputs}>
              {([["Minimum", range.minimum, "Min"], ["Maximum", range.maximum, "Max"]] as const).map(([label, key, short], index) => <Fragment key={key}>
                {index === 1 && <span aria-hidden="true">–</span>}
                <input id={`course-${key}`} type="number" name={key} aria-label={`${label} ${range.name.toLowerCase()}`}
                  min={range.min} max={range.max} step={range.step} inputMode="decimal"
                  defaultValue={filters[key] ?? ""} placeholder={short} className={styles.input} />
              </Fragment>)}
            </div>
          </fieldset>)}
        </div>
      </div>
    </CourseFilterForm>

    <div className={styles.status}>
      {!filterError && <strong role="status">
        {total.toLocaleString("en-US")} {total === 1 ? "course" : "courses"} found
        {filters.query && <> for “{filters.query}”</>}
        {total > 0 && <> · Showing {(page - 1) * COURSES_PER_PAGE + 1}–{Math.min(page * COURSES_PER_PAGE, total)}</>}
      </strong>}
      {dirty && <Link href={clearHref} className={`${styles.pill} ${styles.ghost} ${styles.btn}`}>Clear all</Link>}
    </div>

    {filterError ? <section className={styles.alert} role="alert" aria-labelledby="filter-error-title">
      <h2 id="filter-error-title">Check your filter ranges</h2>
      <p>{filterError}</p>
      <p>Adjust the bounds above and search again.</p>
    </section> : total === 0 ? <div className={styles.empty}>
      <h2 className={styles.emptyTitle}>No courses found</h2>
      <p className={styles.emptyText}>Try another name or code, widen the ranges, or choose a different department.</p>
      <Link href={clearHref} className={`${styles.pill} ${styles.primary} ${styles.btn}`}>Clear filters</Link>
    </div> : <div className={styles.list}>
      {courses.map((course: Course) => {
        const on = compare.includes(course.code);
        const locked = !on && compare.length >= MAX_COMPARISON_COURSES;
        const credits = Number(course.credits);
        const rating = ratingParts(ratings.get(course.id));
        return <article key={course.id} className={`${styles.course} ${on ? styles.courseOn : ""}`}>
          <div className={styles.info}>
            <span className={styles.code}>{course.code}</span>
            <h2 className={styles.title}>{course.name}</h2>
            <span className={styles.meta}>
              {course.department} · {credits} {credits === 1 ? "credit" : "credits"} · Difficulty {rating.difficulty}/5 · Workload {rating.workload}/5
            </span>
            <p className={styles.metaMore}>{rating.more}</p>
            {course.description && <details className={styles.details}>
              <summary>
                <p className={styles.description}>{course.description}</p>
                <span className={styles.expand}>
                  <span className={styles.collapsed}>Read full description ↓</span>
                  <span className={styles.expanded}>Hide description ↑</span>
                </span>
              </summary>
              <p className={styles.full}>{course.description}</p>
            </details>}
            {filters.semester && <>
              <p className={styles.metaMore}><strong>Instructors:</strong> {course.instructors?.join(", ") || "Not listed"}</p>
              <p className={styles.metaMore}><strong>Attributes:</strong> {course.attributes?.join(", ") || "Not listed"}</p>
            </>}
            <Link prefetch={false} href={courseUrl(course.code, { ...filters, page })} className={styles.view}
              aria-label={`View course ${course.code}`}>View course →</Link>
          </div>
          {locked
            ? <button type="button" disabled aria-label={`Comparison full for ${course.code}`}
                className={`${styles.pill} ${styles.compare} ${styles.compareLocked}`}>Limit of {MAX_COMPARISON_COURSES}</button>
            : <Link scroll={false} prefetch={false}
                href={coursesUrl(toggleComparison({ ...filters, page }, course.code))}
                aria-label={`${on ? "Remove" : "Add"} ${course.code} ${on ? "from" : "to"} comparison`}
                className={`${styles.pill} ${styles.compare} ${on ? styles.compareOn : styles.soft} ${styles.btn}`}>
                {on ? "✓ Added" : "+ Compare"}
              </Link>}
        </article>;
      })}
    </div>}

    {total > 0 && <nav className={styles.pages} aria-label="Course pages">
      <span>{page > 1 && <Link href={coursesUrl(filters, page - 1)}>← Previous</Link>}</span>
      <span>Page {page} of {pages}</span>
      <span>{page < pages && <Link href={coursesUrl(filters, page + 1)}>Next →</Link>}</span>
    </nav>}

    <p className={styles.foot}>Semester offerings, instructors and attributes are provided by <a href="https://resis.org/" target="_blank" rel="noreferrer">Resis</a>.
      {filters.semester && " Choose View course for section details and semester-specific registration rules. Saved offerings may change; verify registration details in AUB SIS."}</p>

    {compare.length > 0 && <section className={styles.bar} aria-label="Course comparison selection">
      <div className={styles.barText}>
        <strong aria-live="polite">{compare.length} of {MAX_COMPARISON_COURSES} selected</strong>
        <span className={styles.barCodes}>
          {compare.map((code, index) => <Fragment key={code}>
            {index > 0 && " · "}
            <Link href={coursesUrl(toggleComparison({ ...filters, page }, code))} scroll={false} prefetch={false}
              aria-label={`Remove ${code} from selection`}>{code} ×</Link>
          </Fragment>)}
        </span>
      </div>
      <div className={styles.barButtons}>
        <Link href={coursesUrl({ ...filters, compare: [] })} scroll={false}
          className={`${styles.pill} ${styles.reset} ${styles.btn}`}>Reset</Link>
        {compare.length < 2
          ? <span aria-disabled="true" className={`${styles.pill} ${styles.goOff}`}>Add 1 more</span>
          : <Link href={comparisonUrl(filters)} className={`${styles.pill} ${styles.go} ${styles.btn}`}>Compare courses</Link>}
      </div>
    </section>}
  </>;
}
