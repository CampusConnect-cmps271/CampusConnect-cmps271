import Link from "next/link";
import { COURSE_RANGE_FILTERS, coursesUrl, type CourseFilters } from "./search";
import styles from "./catalogue.module.css";

export function ActiveCourseFilters({ filters, semesterName }: { filters: CourseFilters; semesterName?: string }) {
  const chips: {key:Exclude<keyof CourseFilters,"page" | "compare">;label:string;name:string}[] = [];
  if (filters.query) chips.push({key:"query",label:`Search: ${filters.query}`,name:"search"});
  if (filters.semester) chips.push({key:"semester",label:semesterName ?? `Semester ${filters.semester}`,name:"semester"});
  if (filters.department) chips.push({key:"department",label:filters.department,name:"department"});
  for (const range of COURSE_RANGE_FILTERS) {
    if (filters[range.minimum] !== undefined) chips.push({key:range.minimum,label:`${range.name} ≥ ${filters[range.minimum]}`,name:`minimum ${range.name.toLowerCase()}`});
    if (filters[range.maximum] !== undefined) chips.push({key:range.maximum,label:`${range.name} ≤ ${filters[range.maximum]}`,name:`maximum ${range.name.toLowerCase()}`});
  }
  if (!chips.length) return null;
  return <nav aria-label="Active course filters" className={styles.activeFilters}>
    <span>Filtering by</span>
    <ul className={styles.chips}>{chips.map(({key,label,name}) => <li key={key}><Link prefetch={false} aria-label={`Remove ${name} filter`} className={styles.chip}
      href={coursesUrl({...filters,[key]:key === "query" || key === "department" ? "" : undefined,page:1})}>
      {label} <span aria-hidden="true">×</span>
    </Link></li>)}</ul>
  </nav>;
}
