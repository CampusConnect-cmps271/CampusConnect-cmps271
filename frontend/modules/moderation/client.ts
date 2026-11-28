/**
 * Client-safe entry of the moderation module: "@/modules/moderation/client".
 *
 * The main barrel re-exports server-only code, so Client Components import
 * from here. These are "use server" actions, which Client Components may call.
 */
export { liftAccountSuspension, suspendAccount } from "./actions";
