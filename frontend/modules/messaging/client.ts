/**
 * Client-safe entry of the messaging module: "@/modules/messaging/client".
 *
 * For Client Components outside the module, such as the error pages of
 * /messages and /notifications. The main entry, "@/modules/messaging",
 * re-exports server-only code.
 */
export { PageErrorState } from "./components/MessagingStates";
