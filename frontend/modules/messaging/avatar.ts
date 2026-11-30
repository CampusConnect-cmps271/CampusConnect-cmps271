/** The soft colours conversation avatars take, the same ones as the post and category colours. */
const TINTS = ["#E3EEFB", "#FFEBD2", "#DDF1EF", "#F9E0E8", "#ECE6F8"] as const;

/** A student always gets the same colour, picked from their id. */
export function avatarTint(id: string): string {
  let hash = 0;
  for (const character of id) hash = (hash * 31 + character.charCodeAt(0)) % 997;
  return TINTS[hash % TINTS.length];
}

export function avatarInitial(name: string): string {
  return name.trim().charAt(0).toUpperCase() || "C";
}
