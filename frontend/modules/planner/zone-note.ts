import { normalizeTimeZone } from "./time";

/** Every planner time is shown in Beirut's zone. */
export const PLANNER_TIME_ZONE = "Asia/Beirut";

/** "UTC+1", "UTC-3:30" or "UTC" for a zone at an instant; null for a zone this runtime doesn't know. */
export function utcOffsetLabel(zone: string, at: Date = new Date()): string | null {
  try {
    const name = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "shortOffset" })
      .formatToParts(at)
      .find((part) => part.type === "timeZoneName")?.value;
    // Runtimes write UTC itself as "GMT", "GMT+0" or "UTC+0".
    return name ? name.replace(/^(?:GMT|UTC)/, "UTC").replace(/^UTC[+-]0(?::00)?$/, "UTC") : null;
  } catch {
    return null;
  }
}

/**
 * The extra sentence for a device set to another zone, e.g. "Your device is
 * set to UTC+1 (Europe/Paris); times here are Beirut time." Null when the
 * device is on Beirut's zone or its zone can't be read.
 */
export function deviceZoneNote(deviceZone: string | null | undefined, at: Date = new Date()): string | null {
  const zone = deviceZone ? normalizeTimeZone(deviceZone) : null;
  if (!zone || zone === PLANNER_TIME_ZONE) return null;
  const offset = utcOffsetLabel(zone, at);
  return `Your device is set to ${offset ? `${offset} (${zone})` : zone}; times here are Beirut time.`;
}
