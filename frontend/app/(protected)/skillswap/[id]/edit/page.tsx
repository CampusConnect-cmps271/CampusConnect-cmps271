import { AppShell } from "@/components/AppShell";
import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { BackLink } from "@/modules/navigation/client";
import styles from "@/modules/skillswap/skillswap.module.css";
import { notFound } from "next/navigation";
import { requireUser } from "@/modules/auth";
import { getSkillSwapForEdit, SkillSwapForm, updateSkillSwapPost } from "@/modules/skillswap";

export const metadata: Metadata = {
  title: "Edit skill swap · CampusConnect",
};

export default async function EditSkillSwapPage({ params }: PageProps<"/skillswap/[id]/edit">) {
  await requireUser();
  const { id } = await params;

  // layout.tsx has already answered 404 for anything that isn't the
  // author's published SkillSwap post; this reads the same cached row.
  const swap = await getSkillSwapForEdit(id);
  if (!swap) notFound();

  return (
    <AppShell>
      <div className={styles.root} data-back-bubble>
      <BackLink href={`/posts/${swap.postId}`} aria-label="Back to post" title="Back to post" className={styles.backBubble}>
        <ArrowLeft size={20} strokeWidth={1.8} aria-hidden="true" />
      </BackLink>
      <main id="main-content" className="flex-1 px-4 py-6 sm:py-10">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
          <h1 className="text-2xl font-bold text-[var(--ink)]">Edit skill swap</h1>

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
    </AppShell>
  );
}
