import { ArrowLeft } from "lucide-react";
import { BackLink } from "@/modules/navigation/client";
import {
  BrowseElectives,
  getMyPreferences,
  PreferenceForm,
  getOfferingOptions,
} from "@/modules/electives";
import styles from "@/modules/electives/electives.module.css";
export const metadata = { title: "Elective preferences · CampusConnect" };
export default async function PreferencesPage() {
  const [preferences, offeringOptions] = await Promise.all([getMyPreferences(), getOfferingOptions()]);
  return <div className={styles.root} data-warm-page data-back-bubble><main id="main-content" className={styles.page}>
    <BackLink href="/home" aria-label="Back to feed" title="Back to feed" className={styles.backBubble}>
      <ArrowLeft size={20} strokeWidth={1.8} aria-hidden="true" />
    </BackLink><h1>Find your next elective</h1>
    <BrowseElectives options={offeringOptions} />
    <PreferenceForm initial={preferences} offeringOptions={offeringOptions} />

  </main></div>;
}
