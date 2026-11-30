/**
 * Client-safe entry of the profiles module: "@/modules/profiles/client".
 * The main barrel re-exports server-only queries, so Client Components
 * import the "use server" pin actions from here.
 */
export { pinPost, unpinPost, type PinResult } from "./pin-actions";
