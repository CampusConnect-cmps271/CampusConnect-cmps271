import { AppShell } from "@/components/AppShell";
import { CARD } from "./styles";

const BLOCK = "rounded bg-[var(--maroon-100)]";
const PULSE = "animate-pulse motion-reduce:animate-none";

/** The board's results while they load; the header and search stay above. */
export function BoardSkeleton() {
  return (
    <div role="status" aria-label="Loading skill swaps">
      <ul aria-hidden="true" className={`grid gap-4 md:grid-cols-2 xl:grid-cols-3 ${PULSE}`}>
        {Array.from({ length: 3 }, (_, index) => (
          <li key={index} className={`flex flex-col gap-3 p-4 ${CARD}`}>
            <div className="flex items-center gap-3">
              <div className="size-10 rounded-full bg-[var(--maroon-100)]" />
              <div className="flex flex-1 flex-col gap-2">
                <div className={`h-4 w-1/2 ${BLOCK}`} />
                <div className="h-3 w-1/3 rounded bg-[var(--maroon-50)]" />
              </div>
            </div>
            <div className="h-4 w-5/6 rounded bg-[var(--maroon-50)]" />
            <div className="h-4 w-2/3 rounded bg-[var(--maroon-50)]" />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The SkillSwap form while it loads: new or edit. */
export function FormSkeleton({ label }: { label: string }) {
  return (
    <AppShell>
      <main id="main-content" role="status" aria-label={label} className="flex-1 px-4 py-6 sm:py-10">
        <div aria-hidden="true" className={`mx-auto flex w-full max-w-3xl flex-col gap-4 ${PULSE}`}>
          <div className={`h-5 w-32 ${BLOCK}`} />
          <div className={`h-8 w-56 ${BLOCK}`} />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className={`h-48 ${CARD}`} />
            <div className={`h-48 ${CARD}`} />
          </div>
          <div className={`h-11 w-2/3 ${BLOCK}`} />
          <div className={`h-28 ${CARD}`} />
        </div>
      </main>
    </AppShell>
  );
}
