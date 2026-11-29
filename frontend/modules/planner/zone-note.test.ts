import { describe, expect, it } from "vitest";
import { deviceZoneNote, utcOffsetLabel } from "./zone-note";

// Runs under TZ=UTC and TZ=Asia/Beirut: the note depends on the zone passed in, not the process's.
const WINTER = new Date("2027-02-15T10:00:00Z");
const SUMMER = new Date("2027-07-15T10:00:00Z");

describe("utcOffsetLabel", () => {
  it("names a zone's offset at an instant, with daylight saving", () => {
    expect(utcOffsetLabel("Europe/Paris", WINTER)).toBe("UTC+1");
    expect(utcOffsetLabel("Europe/Paris", SUMMER)).toBe("UTC+2");
    expect(utcOffsetLabel("Asia/Kolkata", WINTER)).toBe("UTC+5:30");
    expect(utcOffsetLabel("America/New_York", WINTER)).toBe("UTC-5");
    expect(utcOffsetLabel("UTC", WINTER)).toBe("UTC");
    expect(utcOffsetLabel("Not/AZone", WINTER)).toBeNull();
  });
});

describe("deviceZoneNote", () => {
  it("says nothing for a device on Beirut time", () => {
    expect(deviceZoneNote("Asia/Beirut", WINTER)).toBeNull();
    expect(deviceZoneNote("asia/beirut", WINTER)).toBeNull();
  });

  it("names the device's offset and zone when it differs", () => {
    expect(deviceZoneNote("Europe/Paris", WINTER)).toBe("Your device is set to UTC+1 (Europe/Paris); times here are Beirut time.");
    expect(deviceZoneNote("UTC", SUMMER)).toBe("Your device is set to UTC (UTC); times here are Beirut time.");
  });

  it("still notes a zone that shares Beirut's offset today, since daylight saving differs", () => {
    expect(deviceZoneNote("Europe/Athens", WINTER)).toBe("Your device is set to UTC+2 (Europe/Athens); times here are Beirut time.");
  });

  it("says nothing when the device's zone can't be read", () => {
    expect(deviceZoneNote(undefined, WINTER)).toBeNull();
    expect(deviceZoneNote("", WINTER)).toBeNull();
    expect(deviceZoneNote("Not/AZone", WINTER)).toBeNull();
  });
});
