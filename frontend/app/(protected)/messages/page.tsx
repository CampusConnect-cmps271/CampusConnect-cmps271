import type { Metadata } from "next";
import styles from "@/modules/messaging/messages.module.css";

export const metadata: Metadata = {
  title: "Messages · CampusConnect",
};

/** The pane beside the list when no conversation is open (desktop; a phone shows only the list). */
export default function MessagesPage() {
  return <div className={styles.pick}>Choose a conversation</div>;
}
