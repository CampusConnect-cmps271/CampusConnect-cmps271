import { attributeCourses, attributeSections } from "./mock-attribute-courses.mjs";
import { ratingFixture } from "./mock-reviews.mjs";

// Entirely synthetic records: these fixtures never contact hosted Supabase.
export const courses = [
  ...Array.from({ length: 27 }, (_, index) => ({
    code: `CMPS ${101 + index}`, name: `Computing elective ${index + 1}`,
    credits: index === 24 ? 3.25 : index === 25 ? 0 : 3, department: "Computer Science", description: "A synthetic computing course for catalogue browser tests. Students explore programming techniques, practical problem solving, and the social context of computing.\n\nThe final project brings together the full set of topics covered during the term. This sentence marks the end of the complete course description.",
  })),
  { code: "CMPS 240", name: "Operating Systems", credits: 3, department: "Computer Science", description: "A synthetic description about operating systems for browser tests.", prerequisites: "Prerequisite: CMPS101 or CMPS 102. Instructor consent may also be required." },
  { code: "CMPS 241", name: "Systems Programming", credits: 3, department: "Computer Science", description: "A synthetic description about systems programming for browser tests.", prerequisites: "Prerequisite: CMPS 101 and CHEM 999, or consent of instructor." },
  { code: "CMPS 261", name: "Machine Learning", credits: 3, department: "Computer Science", description: "Statistical learning and predictive models.", prerequisites: "Prerequisites: CMPS 101, 102 or 103." },
  { code: "MATH 201", name: "Calculus III", credits: 3, department: "Mathematics", description: "Multivariable calculus and applications." },
  { code: "MATH 202", name: "Differential Equations", credits: 3, department: "Mathematics", description: "Ordinary differential equations and modelling." },
].map((course, index) => ({ prerequisites: "", ...course, id: `10000000-0000-4000-8000-${String(index).padStart(12, "0")}` }));

let sharedCatalogueCalls = 0;
let callerCatalogueCalls = 0;

function like(pattern, text) {
  let regex = "";
  for (let index = 0; index < pattern.length; index++) {
    const char = pattern[index];
    if (char === "\\" && index + 1 < pattern.length) {
      regex += pattern[++index].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    } else if (char === "%" || char === "*") regex += ".*";
    else if (char === "_") regex += ".";
    else regex += char.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${regex}$`, "iu").test(text);
}

export async function handleCourses(request, response, url, email) {
  if (url.pathname === "/test/courses/shared-cache-calls") {
    response.end(JSON.stringify({ calls: sharedCatalogueCalls, callerCalls: callerCatalogueCalls })); return true;
  }
  const shared = url.pathname === "/rest/v1/rpc/read_shared_course_catalogue";
  if (shared) sharedCatalogueCalls++;
  if (url.pathname === "/rest/v1/rpc/browse_course_catalogue") callerCatalogueCalls++;
  const semesterFilter = url.pathname === "/rest/v1/course_semester_catalogue";
  const semesterList = url.pathname === "/rest/v1/resis_semesters";
  const ratingFilter = url.pathname === "/rest/v1/course_filter_catalogue" || semesterFilter;
  const departments = url.pathname === "/rest/v1/rpc/list_course_departments";
  const bundle = shared || url.pathname === "/rest/v1/rpc/browse_course_catalogue";
  if (url.pathname !== "/rest/v1/courses" && !ratingFilter && !semesterList && !departments && !bundle) return false;
  if (ratingFilter && email === "filters-unavailable@mail.aub.edu") {
    response.statusCode = 404;
    response.end(JSON.stringify({ code: "PGRST205", message: "Synthetic private filter-view failure" }));
    return true;
  }
  // The shared source accepts only the synthetic server key, like its
  // service_role-only database grant; it has no student's email claim.
  if ((shared && request.headers.apikey !== "sb_secret_test_only") ||
      (!shared && (!email || email === "courses-unavailable@mail.aub.edu"))) {
    response.statusCode = 403;
    response.end(JSON.stringify({ code: "42501", message: "Synthetic database failure details must never reach the page" }));
    return true;
  }
  if (email === "courses-empty@mail.aub.edu" && !semesterList) {
    response.end(JSON.stringify(bundle ? {courses:[],total:0,pages:1,page:1,ratings:[],departments:[],semesters:[]} : []));
    return true;
  }
  if (bundle) {
    let raw = ""; for await (const chunk of request) raw += chunk;
    const p = JSON.parse(raw || "{}");
    let rows = courses.filter((c) => (!p.p_query || c.code.toLowerCase().includes(p.p_code_query.toLowerCase()) || c.name.toLowerCase().includes(p.p_query.toLowerCase()))
      && (!p.p_department || c.department === p.p_department)
      && (p.p_credits_min == null || c.credits >= p.p_credits_min) && (p.p_credits_max == null || c.credits <= p.p_credits_max));
    rows.sort((a, b) => a.department.localeCompare(b.department) || a.code.localeCompare(b.code) || a.id.localeCompare(b.id));
    const total = rows.length, pages = Math.max(1, Math.ceil(total / 24)), page = Math.min(p.p_page, pages);
    rows = rows.slice((page - 1) * 24, page * 24);
    let ratings = email === "ratings-unavailable@mail.aub.edu" ? null : rows.filter((c) => email !== "ratings-missing@mail.aub.edu" || c.code !== "CMPS 104").map(ratingFixture);
    if (email === "ratings-invalid@mail.aub.edu" && ratings?.length) ratings[0].average_overall = 7;
    response.end(JSON.stringify({ courses: rows, total, pages, page, ratings,
      departments: [...new Set(courses.map((c) => c.department))].sort(), semesters: [
        { id: "202720", name: "Spring 2026-2027", synced_at: "2026-11-08T00:00:00Z" },
        { id: "202710", name: "Fall 2026-2027", synced_at: "2026-11-08T00:00:00Z" },
      ] }));
    return true;
  }
  if (departments) {
    response.end(JSON.stringify([...new Set(courses.map((c) => c.department))].sort().map((department) => ({ department }))));
    return true;
  }
  if (semesterList) {
    const semesters = [
      { id: "202720", name: "Spring 2026-2027", synced_at: "2026-11-08T00:00:00Z", active_import_id: "00000000-0000-4000-a000-000000202720" },
      { id: "202710", name: "Fall 2026-2027", synced_at: "2026-11-08T00:00:00Z", active_import_id: "00000000-0000-4000-a000-000000202710" },
    ];
    const id = url.searchParams.get("id");
    response.end(JSON.stringify(id ? semesters.filter(s => s.id === id.slice(3)) : semesters));
    return true;
  }
  let rows = email === "recommendations-attributes@mail.aub.edu" && !semesterFilter ? [...attributeCourses] : [...courses];
  if (semesterFilter) rows = rows.filter((c) => c.code === "CMPS 240").flatMap((course) => ["202720", "202710"].map((semester_id) => ({
    ...course, semester_id, semester_name: semester_id === "202720" ? "Spring 2026-2027" : "Fall 2026-2027",
    synced_at: "2026-11-08T00:00:00Z", source_updated_at: "2026-11-07T23:00:00Z",
    instructors: [semester_id === "202720" ? "Spring Instructor" : "Fall Instructor"],
    attributes: email === "recommendations-attributes@mail.aub.edu" ? ["Social Sciences I", "Social Sciences II", "Science"] : ["Writing in the Discipline"], prerequisite_variants: ["CMPS 101 or CMPS 102"],
    sections: Array.from({ length: 4 }, (_, index) => ({ crn: String((semester_id === "202720" ? 20904 : 10904) + index), section: String(index + 1), title: course.name, credits: 3,
      instructors: [semester_id === "202720" ? "Spring Instructor" : "Fall Instructor"], attributes: ["Writing in the Discipline"],
      prerequisites: "CMPS 101 or CMPS 102", sessions: [{ days: "MW", start: ["09:00", "10:30", "12:00", "14:00"][index], end: ["10:15", "11:45", "13:15", "15:15"][index], type: "Lecture", location: "Test Hall", instructor: "Test Instructor" }],
      source_updated_at: "2026-11-07T23:00:00Z", details_url: "https://www-banner.aub.edu.lb/pls/weba/bwckschd.p_disp_detail_sched?term_in=202720&crn_in=20904", restrictions: null })),
  })));
  if (semesterFilter && email === "recommendations-attributes@mail.aub.edu") rows = attributeCourses.flatMap(course => ["202720", "202710"].map(semester_id => ({
    ...course, semester_id, semester_name:semester_id === "202720" ? "Spring 2026-2027" : "Fall 2026-2027", synced_at:"2026-11-08T00:00:00Z", instructors:["Spring Instructor"],sections:attributeSections(course),prerequisite_variants:[],source_updated_at:null,
  })));
  const semester = url.searchParams.get("semester_id");
  if (semester) rows = rows.filter((row) => row.semester_id === semester.slice(3));
  if (ratingFilter) rows = rows.map((course) => {
    const ratings = ratingFixture(course);
    const round = (value) => Number(new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(value));
    return { ...course, review_count: ratings.review_count,
      difficulty: ratings.review_count >= 3 ? round(ratings.average_difficulty) : null,
      workload: ratings.review_count >= 3 ? round(ratings.average_workload) : null };
  });
  for (const field of ["credits", "difficulty", "workload"]) {
    for (const filter of url.searchParams.getAll(field)) {
      if (filter.startsWith("gte.")) rows = rows.filter((row) => row[field] != null && Number(row[field]) >= Number(filter.slice(4)));
      if (filter.startsWith("lte.")) rows = rows.filter((row) => row[field] != null && Number(row[field]) <= Number(filter.slice(4)));
    }
  }
  const id = url.searchParams.get("id");
  if (id?.startsWith("eq.")) rows = rows.filter((course) => course.id === id.slice(3));
  const code = url.searchParams.get("code");
  if (code?.startsWith("eq.")) rows = rows.filter((course) => course.code === code.slice(3));
  if (code?.startsWith("in.")) {
    if (email === "comparison-unavailable@mail.aub.edu") {
      response.statusCode = 503;
      response.end(JSON.stringify({ code: "57014", message: "Synthetic private comparison failure" }));
      return true;
    }
    if (email === "courses-links-unavailable@mail.aub.edu") {
      response.statusCode = 403;
      response.end(JSON.stringify({ code: "42501", message: "Synthetic prerequisite lookup failure" }));
      return true;
    }
    const codes = code.slice(4, -1).split(",").map((value) => value.replace(/^"|"$/g, ""));
    rows = rows.filter((course) => codes.includes(course.code));
  }
  const department = url.searchParams.get("department");
  if (department) rows = rows.filter((course) => course.department === department.slice(3));
  const or = url.searchParams.get("or");
  if (or) {
    const parts = or.match(/^\(code\.ilike\.("(?:\\.|[^"\\])*"),name\.ilike\.("(?:\\.|[^"\\])*")\)$/);
    if (!parts) {
      response.statusCode = 400;
      response.end(JSON.stringify({ code: "PGRST100", message: "Malformed search filter" }));
      return true;
    }
    rows = rows.filter((course) => like(JSON.parse(parts[1]), course.code) || like(JSON.parse(parts[2]), course.name));
  }
  rows.sort((a, b) => a.department.localeCompare(b.department) || a.code.localeCompare(b.code) || a.id.localeCompare(b.id));
  const total = rows.length;
  const start = Number(url.searchParams.get("offset") ?? 0);
  const limit = Number(url.searchParams.get("limit") ?? 1000);
  rows = rows.slice(start, start + limit);
  response.setHeader("Content-Range", total ? `${start}-${start + rows.length - 1}/${total}` : "*/0");
  if (request.method === "HEAD") response.end();
  else response.end(JSON.stringify(url.searchParams.get("select") === "department"
    ? rows.map(({ department }) => ({ department })) : rows));
  return true;
}
