import { BackLink } from "@/modules/navigation/client";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import styles from "../communities-page.module.css";

/**
 * The frame every community page shares: the warm page, the round back
 * bubble at the far left and a narrow column.
 */
export function CommunityFrame({ backHref, backLabel, children }: { backHref: string; backLabel: string; children: ReactNode }) {
  return (
    <div className={styles.root} data-warm-page data-communities-page data-back-bubble>
      <main id="main-content" className={`${styles.page} ${styles.narrow}`}>
        <BackLink href={backHref} aria-label={backLabel} title={backLabel} className={styles.backBubble}>
          <ArrowLeft size={20} strokeWidth={1.8} aria-hidden="true" />
        </BackLink>
        {children}
      </main>
    </div>
  );
}
