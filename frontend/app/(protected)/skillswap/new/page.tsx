import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/modules/auth";
import { BackLink } from "@/modules/navigation/components/BackLink";
import { createSkillSwapPost, EMPTY_SKILLSWAP_FORM, SkillSwapForm } from "@/modules/skillswap";
import styles from "@/modules/skillswap/skillswap.module.css";

export const metadata: Metadata = {
  title: "Offer a skill swap · CampusConnect",
};

export default async function NewSkillSwapPage() {
  await requireUser();

  return (
    <div className={styles.root} data-warm-page data-narrow-page data-back-bubble>
      <main className={`${styles.page} ${styles.narrow}`}>
        <BackLink href="/skillswap" aria-label="SkillSwap board" title="SkillSwap board" className={styles.backBubble}>
          <ArrowLeft size={20} strokeWidth={1.8} aria-hidden="true" />
        </BackLink>

        <div className={styles.intro}>
          <h1 className={styles.heading}>Offer a skill swap</h1>
          <p className={styles.lead}>
            Say what you can teach and what you&apos;d like to learn. Students who are a good fit can message you to arrange it.
          </p>
        </div>

        <div className={styles.card}>
          <SkillSwapForm
            action={createSkillSwapPost}
            initialValues={EMPTY_SKILLSWAP_FORM}
            submitLabel="Post skill swap"
            pendingLabel="Posting…"
            cancelHref="/skillswap"
          />
        </div>
      </main>
    </div>
  );
}
