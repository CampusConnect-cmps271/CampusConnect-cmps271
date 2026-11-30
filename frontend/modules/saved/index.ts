/**
 * Public API of the saved-posts module. Import from "@/modules/saved", never
 * from a file inside it.
 *
 * Client-safe: it re-exports only a "use server" action, which Client
 * Components may import. Keep server-only code out of this file.
 */
export { toggleSavedPost } from "./actions";
