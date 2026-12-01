import { AppShell } from "@/components/AppShell";
import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { BackLink } from "@/modules/navigation/client";
import styles from "@/modules/skillswap/skillswap.module.css";
import { requireUser } from "@/modules/auth";
import { createSkillSwapPost, prefillSkillSwapForm, SkillSwapForm } from "@/modules/skillswap";

export const metadata: Metadata = {
  title: "Offer a skill swap · CampusConnect",
};

export default async function NewSkillSwapPage({ searchParams }: PageProps<"/skillswap/new">) {
  await requireUser();
  // From a search with no results: ?learn=python or ?teach=python.
  const initialValues = prefillSkillSwapForm(await searchParams);

  return (
    <AppShell>
      <div className={styles.root} data-back-bubble>
      <BackLink href="/skillswap" aria-label="SkillSwap board" title="SkillSwap board" className={styles.backBubble}>
        <ArrowLeft size={20} strokeWidth={1.8} aria-hidden="true" />
      </BackLink>
      <main id="main-content" className="flex-1 px-4 py-6 sm:py-10">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[var(--ink)]">Offer a skill swap</h1>
            <p className="mt-1 text-sm text-[var(--ink-soft)]">
              Say what you can teach and what you&apos;d like to learn. Students who are a good fit
              can message you to arrange it.
            </p>
          </div>

          <SkillSwapForm
            action={createSkillSwapPost}
            initialValues={initialValues}
            submitLabel="Post skill swap"
            pendingLabel="Posting…"
            cancelHref="/skillswap"
          />
        </div>
      </main>
      </div>
    </AppShell>
  );
}
