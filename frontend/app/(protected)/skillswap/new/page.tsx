import { AppShell } from "@/components/AppShell";
import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/modules/auth";
import { createSkillSwapPost, prefillSkillSwapForm, SkillSwapForm } from "@/modules/skillswap";

export const metadata: Metadata = {
  title: "Offer a skill swap · CampusConnect",
};

const BACK = "inline-flex min-h-11 items-center self-start rounded-md text-sm font-semibold text-[var(--maroon)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)]";

export default async function NewSkillSwapPage({ searchParams }: PageProps<"/skillswap/new">) {
  await requireUser();
  // From a search with no results: ?learn=python or ?teach=python.
  const initialValues = prefillSkillSwapForm(await searchParams);

  return (
    <AppShell>
      <main id="main-content" className="flex-1 px-4 py-6 sm:py-10">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
          <Link href="/skillswap" className={BACK}>
            <span aria-hidden="true">←</span> SkillSwap board
          </Link>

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
    </AppShell>
  );
}
