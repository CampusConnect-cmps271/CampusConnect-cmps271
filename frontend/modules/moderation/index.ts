/**
 * Public API of the moderation module. Import from "@/modules/moderation",
 * never from a file inside it.
 *
 * Note: this barrel re-exports server-only code, so a Client Component must
 * not import it. Client Components import "@/modules/moderation/client" instead.
 */
export { liftAccountSuspension, suspendAccount } from "./actions";
export { default as ModerationQueue, type ModerationQueueItem } from "./moderation-queue";
export { default as ReportDialog } from "./report-dialog";
export { checkContentRestrictions } from "./restrictions";
export { readCurrentSuspension, suspensionMessage } from "./suspensions";
