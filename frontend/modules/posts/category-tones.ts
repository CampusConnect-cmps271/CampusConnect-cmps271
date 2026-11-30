/** Card colour and tag text colour per category, shared by the feed and the post page. */
export const CATEGORY_TONES: Record<string, { card: string; tagInk: string }> = {
  Housing: { card: "#E3EEFB", tagInk: "#174A80" },
  "Campus Life": { card: "#FFEBD2", tagInk: "#87470A" },
  "Clubs & Events": { card: "#F9E0E8", tagInk: "#7A1E36" },
  Academics: { card: "#E4F2E7", tagInk: "#1E5B35" },
  General: { card: "#ECE6F8", tagInk: "#4B3A8A" },
  SkillSwap: { card: "#DDF1F0", tagInk: "#14595A" },
};

export const FALLBACK_TONE = CATEGORY_TONES.General;
