/**
 * Public API of the comments module. Import from "@/modules/comments", never
 * from a file inside it.
 *
 * Client-safe: it re-exports only a "use server" action, which Client
 * Components may import. Keep server-only code out of this file.
 */
export { addComment } from "./actions";
