"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentProps } from "react";
import { canGoBack } from "../nav-history";

/**
 * A back button. It goes to the page the student came from, as the browser's
 * Back does; when they landed here directly there is nothing to go back to,
 * so it takes the address it was given. Opening it in a new tab still works.
 */
export function BackLink({ onClick, ...props }: ComponentProps<typeof Link>) {
  const router = useRouter();

  return (
    <Link
      {...props}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (canGoBack()) {
          event.preventDefault();
          router.back();
        }
      }}
    />
  );
}
