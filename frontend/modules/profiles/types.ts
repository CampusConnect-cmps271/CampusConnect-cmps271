/** A student's profile as the app reads it. Holds no email or Auth data. */
export type Profile = {
  id: string;
  fullName: string;
  major: string | null;
  graduationYear: number | null;
  bio: string | null;
  interests: string[];
  pinnedPostId: string | null;
};

/**
 * What a list says about a student next to something they posted: fields the
 * public profile page already shows, never anything else.
 */
export type ProfilePreview = Pick<Profile, "id" | "fullName" | "major" | "graduationYear" | "interests">;

/** A pinned post, shaped for the card at the top of a profile. */
export type PinnedPost = {
  id: string;
  title: string;
  category: string;
  excerpt: string;
  createdAt: string;
};
