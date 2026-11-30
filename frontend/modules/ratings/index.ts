/**
 * Public API of the ratings module. Import from "@/modules/ratings", never
 * from a file inside it.
 *
 * Note: this barrel re-exports server-only code, so a Client Component must
 * not import it. The model's RatingSummary type is exported as
 * RatingSummaryData because the RatingSummary component has the same name.
 */
export { getCourseRatings } from "./queries";
export {
  formatRating,
  MIN_RATING_REVIEWS,
  RATING_DIMENSIONS,
  ratingRowSchema,
  summarizeRating,
  type RatingSummary as RatingSummaryData,
} from "./model";
export { RatingSection } from "./RatingSection";
export { RatingSummary } from "./RatingSummary";
