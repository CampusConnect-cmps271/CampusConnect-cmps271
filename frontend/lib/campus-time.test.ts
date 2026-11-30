import { describe, expect, it } from "vitest";
import { campusDay, campusDaysAgo, formatCampusDate, formatCampusDateTime, formatClock, formatDayLabel, formatListTime, formatWhen } from "./campus-time";

// Runs under the machine's zone, TZ=UTC and TZ=Asia/Beirut (vitest.config.mts):
// the text must be Beirut's whichever zone the server or browser is in.
// 29 Nov 2026 is winter time in Beirut, UTC+2.
const now = new Date("2026-11-29T12:00:00Z"); // 14:00 in Beirut

describe("campus time", () => {
  it("reads the date and the clock in Beirut, not the machine's zone", () => {
    // 23:30 UTC on 28 Nov is already 01:30 on 29 Nov in Beirut.
    expect(campusDay("2026-11-28T23:30:00Z")).toBe("2026-11-29");
    expect(formatClock("2026-11-28T23:30:00Z")).toBe("01:30");
    expect(formatClock("2026-11-29T12:05:00Z")).toBe("14:05");
    // Summer time, UTC+3.
    expect(formatClock("2026-07-01T09:00:00Z")).toBe("12:00");
  });

  it("counts Beirut calendar days, never below zero", () => {
    expect(campusDaysAgo("2026-11-28T22:30:00Z", now)).toBe(0); // 00:30 on the 29th
    expect(campusDaysAgo("2026-11-28T21:30:00Z", now)).toBe(1); // 23:30 on the 28th
    expect(campusDaysAgo("2026-11-30T09:00:00Z", now)).toBe(0);
  });

  it("gives a list row its time today, Yesterday, then a date", () => {
    expect(formatListTime("2026-11-29T12:05:00Z", now)).toBe("14:05");
    expect(formatListTime("2026-11-28T21:30:00Z", now)).toBe("Yesterday");
    expect(formatListTime("2026-11-03T08:00:00Z", now)).toBe("3 Nov");
    expect(formatListTime("2025-12-30T08:00:00Z", now)).toBe("30 Dec 2025");
  });

  it("says when with the time", () => {
    expect(formatWhen("2026-11-29T07:15:00Z", now)).toBe("09:15");
    expect(formatWhen("2026-11-28T16:00:00Z", now)).toBe("Yesterday, 18:00");
    expect(formatWhen("2026-11-03T08:00:00Z", now)).toBe("3 Nov, 10:00");
    expect(formatWhen("2025-12-30T08:00:00Z", now)).toBe("30 Dec 2025, 10:00");
  });

  it("labels days for separators", () => {
    expect(formatDayLabel("2026-11-29T05:00:00Z", now)).toBe("Today");
    expect(formatDayLabel("2026-11-28T05:00:00Z", now)).toBe("Yesterday");
    expect(formatDayLabel("2026-11-02T10:00:00Z", now)).toBe("Mon 2 Nov");
    expect(formatDayLabel("2025-12-30T10:00:00Z", now)).toBe("30 Dec 2025");
  });

  it("gives full Beirut dates and times for records (SCRUM-308)", () => {
    // 23:30 UTC on 28 Nov is 01:30 on 29 Nov in Beirut; summer time is UTC+3.
    expect(formatCampusDate("2026-11-28T23:30:00Z")).toBe("29 Nov 2026");
    expect(formatCampusDateTime("2026-11-28T23:30:00Z")).toBe("29 Nov 2026, 01:30");
    expect(formatCampusDateTime("2026-07-01T09:00:00Z")).toBe("1 Jul 2026, 12:00");
  });
});
