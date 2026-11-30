import { AppShell } from "@/components/AppShell";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/modules/auth";
import { getSkillSwapForEdit, SkillSwapForm, updateSkillSwapPost } from "@/modules/skillswap";

export const metadata: Metadata = {
  title: "Edit skill swap · CampusConnect",
};

const BACK = "inline-flex min-h-11 items-center self-start rounded-md text-sm font-semibold text-[var(--maroon)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--maroon)]";

export default async function EditSkillSwapPage({ params }: PageProps<"/skillswap/[id]/edit">) {
  await requireUser();
  const { id } = await params;

  // layout.tsx has already answered 404 for anything that isn't the
  // author's published SkillSwap post; this reads the same cached row.
  const swap = await getSkillSwapForEdit(id);
  if (!swap) notFound();

  return (
    <AppShell>
      <main id="main-content" className="flex-1 px-4 py-6 sm:py-10">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
          <Link href={`/posts/${swap.postId}`} className={BACK}>
            <span aria-hidden="true">←</span> Back to post
          </Link>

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
    </AppShell>
  );
}
