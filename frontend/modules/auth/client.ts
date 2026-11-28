/**
 * Client-safe entry of the auth module: "@/modules/auth/client".
 *
 * The main barrel re-exports server-only code (sessions, roles), so Client
 * Components and shared files used by them import from here. Only add exports
 * that are safe in a browser bundle.
 */
export {
  DEFAULT_SIGNED_IN_PATH,
  FORGOT_PASSWORD_PATH,
  LOGIN_PATH,
  REGISTER_PATH,
  verifyEmailPathFor,
} from "./navigation";
export { PASSWORD_RULES, passwordProblems } from "./password";
export { LogoutButton } from "./components/LogoutButton";
