import { recommendationsPOST } from "@/modules/electives";
import { trackApiRequest } from "@/modules/logging";

export const POST = trackApiRequest(
  "/api/electives/recommendations",
  "POST",
  recommendationsPOST
);
