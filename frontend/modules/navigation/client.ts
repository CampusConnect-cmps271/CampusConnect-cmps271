/**
 * Client-safe entry of the navigation module: "@/modules/navigation/client".
 * The main barrel exports the server-rendered header, so Client Components
 * import the back button and the history recorder from here.
 */
export { BackLink } from "./components/BackLink";
export { NavigationTracker } from "./components/NavigationTracker";
