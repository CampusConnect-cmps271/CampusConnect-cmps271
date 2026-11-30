/**
 * Client-safe entry of the campus assistant module:
 * "@/modules/campus-assistant/client". The main barrel reads the provider and
 * the database, so Client Components import the pure composer helpers from here.
 */
export { decideKey, splitBilingual, type KeyDecision } from "./composer";
