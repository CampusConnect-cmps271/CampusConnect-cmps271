/**
 * Client-safe entry of the posts module: "@/modules/posts/client".
 *
 * The main barrel re-exports server-only code, so Client Components import
 * from here: the "use server" actions, which Client Components may call, and
 * the zod post schema that client-side forms validate with, and the
 * browser-side shrinking of a post's image before it is sent.
 */
export { createPost } from "./actions";
export { deletePost } from "./delete-actions";
export { editPost } from "./edit-actions";
export { togglePostUpvote } from "./upvote-actions";
export { postSchema } from "./schema";
export { shrinkPostImage } from "./shrink-image";
export { POST_IMAGE_ALT_MAX } from "./image-rules";
