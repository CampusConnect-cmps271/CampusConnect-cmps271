/**
 * Client-safe entry of the SkillSwap module: "@/modules/skillswap/client".
 *
 * For Client Components outside the module, such as the error pages of
 * /skillswap. The main entry, "@/modules/skillswap", re-exports server-only code.
 */
export { SkillSwapErrorState } from "./components/SkillSwapStates";
export { SkillSwapText } from "./components/SkillSwapText";
export { skillSwapText } from "./format";
