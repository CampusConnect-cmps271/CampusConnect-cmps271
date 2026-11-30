import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/modules/auth";
import { BackLink } from "@/modules/navigation/components/BackLink";
import { getSkillSwapForEdit, SkillSwapForm, updateSkillSwapPost } from "@/modules/skillswap";
import styles from "@/modules/skillswap/skillswap.module.css";

export const metadata: Metadata = {
  title: "Edit skill swap · CampusConnect",
};

type EditSkillSwapPageProps = {
  params: Promise<{ id: string }>;
};

export default async function EditSkillSwapPage({ params }: EditSkillSwapPageProps) {
  await requireUser();
  const { id } = await params;

  // Only the author's published SkillSwap posts; anything else is not found.
  const swap = await getSkillSwapForEdit(id);
  if (!swap) notFound();

  return (
    <div className={styles.root} data-warm-page data-narrow-page data-back-bubble>
      <main className={`${styles.page} ${styles.narrow}`}>
        <BackLink href={`/posts/${swap.postId}`} aria-label="Back to the skill swap" title="Back to the skill swap" className={styles.backBubble}>
          <ArrowLeft size={20} strokeWidth={1.8} aria-hidden="true" />
        </BackLink>

        <h1 className={styles.heading}>Edit skill swap</h1>

        <div className={styles.card}>
          <SkillSwapForm
            action={updateSkillSwapPost.bind(null, swap.postId)}
            initialValues={{
              canTeach: swap.canTeach,
              wantsToLearn: swap.wantsToLearn,
              meetingMethod: swap.meetingMethod,
              availability: swap.availability ?? "",
              details: swap.details ?? "",
            }}
            submitLabel="Save changes"
            pendingLabel="Saving…"
            cancelHref={`/posts/${swap.postId}`}
          />
        </div>
      </main>
    </div>
  );
}
