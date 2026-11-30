import { AppShell } from "@/components/AppShell";
import Link from "next/link";

export default function PlannerNotFound() {
  return (
    <AppShell>
      <main id="main-content" className="flex-1 bg-white px-4 py-10">
        <section className="mx-auto flex max-w-xl flex-col gap-3 text-center">
          <h1 className="text-2xl font-bold text-[var(--ink)]">Page not found</h1>
          <p className="text-sm text-[var(--ink-soft)]">There&apos;s no planner page at this address.</p>
          <Link href="/planner" className="inline-flex min-h-11 items-center justify-center font-medium text-[var(--maroon)] hover:underline">
            Go to my plans
          </Link>
        </section>
      </main>
    </AppShell>
  );
}
