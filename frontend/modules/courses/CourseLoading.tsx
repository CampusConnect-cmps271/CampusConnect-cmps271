import { AppShell } from "@/components/AppShell";
import styles from "./courses.module.css";

export function CourseLoading({detail = false}: {detail?:boolean}) {
  return <AppShell><main id="main-content" className={styles.page}>
    <p role="status">{detail ? "Loading course information…" : "Loading the course catalogue…"}</p>
    <div className={styles.loadingGrid} aria-hidden="true">
      {Array.from({length:detail ? 3 : 6},(_,index)=><div key={index} className={styles.loadingCard}>
        <span /><span /><span />
      </div>)}
    </div>
  </main></AppShell>;
}
