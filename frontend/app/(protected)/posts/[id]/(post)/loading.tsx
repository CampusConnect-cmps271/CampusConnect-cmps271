import { AppShell } from "@/components/AppShell";

const BLOCK = "rounded bg-[var(--maroon-100)]";

export default function PostLoading() {
  return (
    <AppShell>
      <main id="main-content" role="status" aria-label="Loading the post" className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6">
        <div aria-hidden="true" className="flex animate-pulse flex-col gap-4 motion-reduce:animate-none">
          <div className={`h-4 w-28 ${BLOCK}`} />
          <div className="flex flex-col gap-4 rounded-xl border border-[var(--border)] p-6">
            <div className={`h-6 w-24 rounded-full ${BLOCK}`} />
            <div className={`h-8 w-3/4 ${BLOCK}`} />
            <div className="h-4 w-1/2 rounded bg-[var(--maroon-50)]" />
            <div className="h-24 rounded bg-[var(--maroon-50)]" />
          </div>
        </div>
      </main>
    </AppShell>
  );
}
