import Link from "next/link";
import { CommunityFrame } from "@/modules/communities";
import styles from "@/modules/communities/communities-page.module.css";

export default function CommunityNotFound() {
  return (
    <CommunityFrame backHref="/communities" backLabel="Communities">
      <div className={styles.empty}>
        <h1 className={styles.sectionTitle}>Community not found</h1>
        <p className={styles.emptyText}>There is no community at this address.</p>
        <Link href="/communities?view=find" className={`${styles.pill} ${styles.primary} ${styles.btn}`}>
          Find communities
        </Link>
      </div>
    </CommunityFrame>
  );
}
