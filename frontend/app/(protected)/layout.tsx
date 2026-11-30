import { Suspense, type ReactNode } from "react";
import { NavigationTracker } from "@/modules/navigation/components/NavigationTracker";
import { requireUser } from "@/modules/auth";
import { AppHeader, BackToTop } from "@/modules/navigation";
import { fraunces, jakarta, plexArabic } from "./fonts";

/**
 * Every page in this route group requires a signed-in student.
 *
 * This is a convenience gate, not the only one: each page and Server Action
 * still checks for itself, because a layout does not re-run on every request
 * and a Server Action POSTs to the route rather than through this layout.
 */
export default async function ProtectedLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireUser();

  return (
    <div className={`${fraunces.variable} ${jakarta.variable} ${plexArabic.variable} flex flex-1 flex-col bg-[#FFF9F6]`}>
      <Suspense fallback={null}>
        <NavigationTracker />
      </Suspense>
      <AppHeader />
      {children}
      <BackToTop />
    </div>
  );
}
