import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/modules/auth";
import { AssistantPanel } from "@/modules/campus-assistant";
import styles from "@/modules/campus-assistant/components/assistant.module.css";
import { BackLink } from "@/modules/navigation/client";

export const metadata: Metadata = {
  title: "Campus assistant · CampusConnect",
};

export default async function AssistantPage() {
  const user = await requireUser();

  return (
    <div className={styles.root} data-warm-page data-narrow-page data-back-bubble>
      <main id="main-content" className={styles.page}>
        <BackLink href="/home" aria-label="Back to home" title="Back to home" className={styles.backBubble}>
          <ArrowLeft size={20} strokeWidth={1.8} aria-hidden="true" />
        </BackLink>
        {/* Keyed by the student, so a shared browser tab never shows another student's saved chat. */}
        <AssistantPanel key={user.id} userId={user.id} />
      </main>
    </div>
  );
}
