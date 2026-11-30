/**
 * The browser SDK functions we use, and nothing else. browser.ts loads this
 * module lazily: naming the functions here, instead of importing the whole
 * "@sentry/nextjs" namespace, lets the bundler leave Replay, Feedback and the
 * rest of the SDK out of the chunk every visitor downloads.
 */
export { addBreadcrumb, captureException, getClient, init, withScope } from "@sentry/nextjs";
