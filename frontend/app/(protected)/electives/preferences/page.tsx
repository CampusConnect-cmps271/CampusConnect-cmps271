import { BackLink } from "@/modules/navigation/components/BackLink";
import { ArrowLeft } from "lucide-react";
import { getMyPreferences, PreferenceWizard } from "@/modules/electives";
import styles from "@/modules/electives/electives.module.css";
import { getOfferingOptions } from "@/modules/electives/offering-options";

export const metadata = { title: "Elective preferences · CampusConnect" };

export default async function PreferencesPage() {
  // The semesters come with the page; instructor and attribute suggestions load per semester, when needed.
  const [preferences, offeringOptions] = await Promise.all([getMyPreferences(), getOfferingOptions()]);
  return (
    <div className={styles.root} data-warm-page data-electives-page data-back-bubble>
      <main className={styles.page}>
        <BackLink href="/home" aria-label="Back to feed" title="Back to feed" className={styles.backBubble}>
          <ArrowLeft size={20} strokeWidth={1.8} aria-hidden="true" />
        </BackLink>

        <div className={styles.intro}>
          <h1 className={styles.heading}>
            Find your next <span className={styles.accent}>elective</span>
          </h1>
          <p className={styles.lead}>Only you can see your preferences.</p>
        </div>

        <PreferenceWizard initial={preferences} offeringOptions={offeringOptions} />
      </main>
    </div>
  );
}
