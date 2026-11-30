"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { recordNavigation } from "../nav-history";

/** Records each page of the signed-in area, for the back buttons. Renders nothing. */
export function NavigationTracker() {
  const pathname = usePathname();
  const search = useSearchParams().toString();

  useEffect(() => {
    recordNavigation(search ? `${pathname}?${search}` : pathname);
  }, [pathname, search]);

  return null;
}
