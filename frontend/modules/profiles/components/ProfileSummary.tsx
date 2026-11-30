import type { ReactNode } from "react";
import type { Profile } from "../types";
import styles from "../profile.module.css";

const CHIP_TONES = [
  ["#E3EEFB", "#174A80"],
  ["#FFEBD2", "#87470A"],
  ["#DDF1EF", "#0F5C57"],
  ["#F9E0E8", "#7A1E36"],
] as const;

/** "Major · Class of 2027", with whichever parts exist. */
export function profileSubtitle(profile: Pick<Profile, "major" | "graduationYear">): string {
  return [profile.major, profile.graduationYear ? `Class of ${profile.graduationYear}` : null]
    .filter(Boolean)
    .join(" · ");
}

type ProfileSummaryProps = {
  profile: Profile;
  /** The owner's card invites a new account to add something; others do not. */
  invite?: boolean;
  /** Where "Edit profile" or "Message" sits. */
  children?: ReactNode;
};

/** The profile card: banner, avatar, name, details and one action. Shows only what exists. */
export function ProfileSummary({ profile, invite = false, children }: ProfileSummaryProps) {
  const subtitle = profileSubtitle(profile);
  const bio = profile.bio?.trim() ?? "";
  const bare = !subtitle && !bio && profile.interests.length === 0;

  return (
    <article className={styles.card}>
      <div aria-hidden="true" className={styles.cover}>
        <span className={styles.coverA} />
        <span className={styles.coverB} />
      </div>
      <div className={styles.who}>
        <span aria-hidden="true" className={styles.avatar}>
          {profile.fullName.trim().charAt(0).toUpperCase() || "?"}
        </span>
        <h1 dir="auto" className={styles.name}>
          {profile.fullName}
        </h1>
        {subtitle ? (
          <span dir="auto" className={styles.sub}>
            {subtitle}
          </span>
        ) : null}
        {bio ? (
          <p dir="auto" className={styles.bio}>
            {bio}
          </p>
        ) : null}
        {profile.interests.length > 0 ? (
          <ul aria-label="Interests" className={styles.chips}>
            {profile.interests.map((interest, index) => {
              const [background, color] = CHIP_TONES[index % CHIP_TONES.length];
              return (
                <li key={interest} dir="auto" className={styles.chip} style={{ background, color }}>
                  {interest}
                </li>
              );
            })}
          </ul>
        ) : null}
        {invite && bare ? <p className={styles.bare}>Add a little about yourself whenever you like.</p> : null}
        {children ? <div className={styles.action}>{children}</div> : null}
      </div>
    </article>
  );
}
