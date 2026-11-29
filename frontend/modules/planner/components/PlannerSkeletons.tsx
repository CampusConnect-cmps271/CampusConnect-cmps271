import { AppShell } from "@/components/AppShell";

const BLOCK = "rounded bg-[var(--maroon-100)]";

/** /planner while it loads: the heading, the plan list and the new-plan form. */
export function PlannerListSkeleton() {
  return (
    <AppShell>
      <main id="main-content" className="flex-1 bg-white px-4 py-6 sm:py-10" role="status" aria-label="Loading your semester plans">
        <div className="mx-auto flex w-full max-w-3xl animate-pulse flex-col gap-4 motion-reduce:animate-none" aria-hidden="true">
          <div className={`h-7 w-48 ${BLOCK}`} />
          <div className="h-16 rounded-lg bg-[var(--maroon-50)]" />
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="h-24 rounded-xl border border-[var(--border)]" />
          ))}
        </div>
      </main>
    </AppShell>
  );
}

/** A plan (and /calendar, on its way to one) while it loads: the sidebar and the calendar. */
export function PlanSkeleton({ label = "Loading your semester plan" }: { label?: string }) {
  return (
    <AppShell>
      <main id="main-content" className="flex-1 bg-[var(--maroon-50)] px-4 py-5 sm:px-6 sm:py-6" role="status" aria-label={label}>
        <div
          className="mx-auto grid w-full max-w-[96rem] animate-pulse gap-6 motion-reduce:animate-none lg:grid-cols-[minmax(18rem,22rem)_minmax(0,1fr)]"
          aria-hidden="true"
        >
          <div className="flex flex-col gap-4">
            <div className={`h-8 w-56 ${BLOCK}`} />
            <div className={`h-4 w-40 ${BLOCK}`} />
            <div className="h-64 rounded-xl border border-[var(--border)] bg-white" />
            <div className="h-28 rounded-xl border border-[var(--border)] bg-white" />
          </div>
          <div className="flex flex-col gap-4">
            <div className="h-14 rounded-xl border border-[var(--border)] bg-white" />
            <div className={`h-7 w-64 ${BLOCK}`} />
            <div className="h-[28rem] rounded-xl border border-[var(--border)] bg-white" />
          </div>
        </div>
      </main>
    </AppShell>
  );
}
