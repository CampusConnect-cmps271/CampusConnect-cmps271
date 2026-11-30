import type { ProfilePreview } from "@/modules/profiles";
import type { MeetingMethod } from "./schema";

/** A SkillSwap post's details, as the post page and the edit form read them. */
export type SkillSwapPostDetails = {
  postId: string;
  authorId: string;
  canTeach: string;
  wantsToLearn: string;
  meetingMethod: MeetingMethod;
  availability: string | null;
  details: string | null;
};

/** One card on the board, with what the poster's public profile shows. */
export type SkillSwapCard = {
  postId: string;
  author: ProfilePreview;
  canTeach: string;
  wantsToLearn: string;
  meetingMethod: MeetingMethod;
  availability: string | null;
  createdAt: string;
};
