import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { BackLink } from "@/modules/navigation/client";
import styles from "../profile.module.css";

/** The page frame for every profile screen: warm background, the round back bubble, a 760px column. */
export function ProfileFrame({ children }: { children: ReactNode }) {
  return (
    <div className={styles.root} data-warm-page data-narrow-page data-back-bubble>
      <main id="main-content" className={styles.page}>
        <BackLink href="/home" aria-label="Back" title="Back" className={styles.backBubble}>
          <ArrowLeft size={20} strokeWidth={1.8} aria-hidden="true" />
        </BackLink>
        {children}
      </main>
    </div>
  );
}
