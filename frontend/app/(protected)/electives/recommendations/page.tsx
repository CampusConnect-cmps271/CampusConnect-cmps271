import { BackLink } from "@/modules/navigation/client";
import { ArrowLeft } from "lucide-react";
import { getMyPreferences, RecommendationsView } from "@/modules/electives";
import styles from "@/modules/electives/electives.module.css";

export const metadata = { title: "Elective recommendations · CampusConnect" };

export default async function RecommendationsPage() {
  const preferences = await getMyPreferences();
  return (
    <div className={styles.root} data-warm-page data-wide-page data-back-bubble>
      <main id="main-content" className={`${styles.page} ${styles.wide}`}>
        <BackLink href="/home" aria-label="Back to feed" title="Back to feed" className={styles.backBubble}>
          <ArrowLeft size={20} strokeWidth={1.8} aria-hidden="true" />
        </BackLink>

        <h1 className={styles.heading}>
          Find your next <span className={styles.accent}>elective</span>
        </h1>

        <RecommendationsView preferences={preferences} />
      </main>
    </div>
  );
}
