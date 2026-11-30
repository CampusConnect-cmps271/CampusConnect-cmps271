import { AppShell } from "@/components/AppShell";

const BLOCK = "rounded bg-[var(--maroon-100)]";
const PULSE = "animate-pulse motion-reduce:animate-none";

/** A list of rows while it loads: the inbox, or the notifications. */
export function ListSkeleton({ label, rows = 4 }: { label: string; rows?: number }) {
  return (
    <AppShell>
      <main id="main-content" role="status" aria-label={label} className="flex-1 px-4 py-6 sm:px-8 sm:py-8">
        <div aria-hidden="true" className={`mx-auto flex w-full max-w-3xl flex-col gap-4 ${PULSE}`}>
          <div className={`h-8 w-40 ${BLOCK}`} />
          <div className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-white">
            {Array.from({ length: rows }, (_, index) => (
              <div key={index} className="flex items-center gap-3 px-4 py-3">
                <div className="size-10 shrink-0 rounded-full bg-[var(--maroon-100)]" />
                <div className="flex flex-1 flex-col gap-2">
                  <div className={`h-4 w-1/3 ${BLOCK}`} />
                  <div className="h-3 w-2/3 rounded bg-[var(--maroon-50)]" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>
    </AppShell>
  );
}

/** A conversation while it loads: the header, a few messages and the send box. */
export function ConversationSkeleton() {
  return (
    <AppShell>
      <main id="main-content" role="status" aria-label="Loading the conversation" className="flex-1 px-4 py-4 sm:px-8 sm:py-8">
        <div aria-hidden="true" className={`mx-auto flex w-full max-w-3xl flex-col gap-4 ${PULSE}`}>
          <div className={`h-5 w-28 ${BLOCK}`} />
          <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-white">
            <div className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-3">
              <div className="size-10 rounded-full bg-[var(--maroon-100)]" />
              <div className={`h-5 w-40 ${BLOCK}`} />
            </div>
            <div className="flex h-[60vh] min-h-64 flex-col justify-end gap-3 px-4 py-4">
              <div className="h-10 w-2/3 self-start rounded-2xl bg-[var(--maroon-50)]" />
              <div className="h-10 w-1/2 self-end rounded-2xl bg-[var(--maroon-100)]" />
              <div className="h-10 w-3/5 self-start rounded-2xl bg-[var(--maroon-50)]" />
            </div>
            <div className="border-t border-[var(--border)] p-4">
              <div className="h-20 rounded-lg border border-[var(--border)]" />
            </div>
          </div>
        </div>
      </main>
    </AppShell>
  );
}
