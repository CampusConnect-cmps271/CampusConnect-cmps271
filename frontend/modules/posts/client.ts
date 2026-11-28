/**
 * Client-safe entry of the posts module: "@/modules/posts/client".
 *
 * The main barrel re-exports server-only code, so Client Components import
 * from here. These are "use server" actions, which Client Components may call.
 */
export { createPost } from "./actions";
export { deletePost } from "./delete-actions";
export { editPost } from "./edit-actions";
export { togglePostUpvote } from "./upvote-actions";
