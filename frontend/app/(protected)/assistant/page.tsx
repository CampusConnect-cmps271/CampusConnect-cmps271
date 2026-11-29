import { AppShell } from "@/components/AppShell";
import type { Metadata } from "next";
import { requireUser } from "@/modules/auth";
import { AssistantPanel } from "@/modules/campus-assistant";

export const metadata: Metadata = {
  title: "Campus assistant · CampusConnect",
};

export default async function AssistantPage() {
  const user = await requireUser();

  return (
    <AppShell>
      <main id="main-content" className="flex-1 px-4 py-6 sm:py-8">
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
          <div>
            <h1 className="text-2xl font-bold text-[var(--ink)]">Campus assistant</h1>
            <p className="mt-1 text-sm text-[var(--ink-soft)]">
              Find answers about AUB services, courses and your campus plans.
            </p>
          </div>
          <AssistantPanel key={user.id} userId={user.id} />
        </div>
      </main>
    </AppShell>
  );
}
