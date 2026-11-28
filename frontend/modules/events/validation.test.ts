
import { describe, expect, it } from "vitest";

import {
  beirutLocalToIso,
  getEventValues,
  validateEvent,
  type EventFormValues,
} from "./validation";

function validValues(
  overrides: Partial<EventFormValues> = {},
): EventFormValues {
  return {
    title: "Campus Workshop",
    description: "A workshop for students.",
    startsAt: "2026-12-10T10:00",
    endsAt: "2026-12-10T12:00",
    location: "AUB",
    category: "Academics",
    registrationUrl: "",
    clubName: "",
    ...overrides,
  };
}

describe("Event validation", () => {
  it("accepts a valid published event", () => {
    const result = validateEvent(
      validValues(),
      "published",
    );

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual({});
  });

  it("requires a title", () => {
    const result = validateEvent(
      validValues({ title: "" }),
      "published",
    );

    expect(result.errors.title).toBeDefined();
  });

  it("rejects titles over 200 characters", () => {
    const result = validateEvent(
      validValues({ title: "A".repeat(201) }),
      "published",
    );

    expect(result.valid).toBe(false);
  });

  it("requires descriptions for published events", () => {
    const result = validateEvent(
      validValues({ description: "" }),
      "published",
    );

    expect(result.errors.description).toBeDefined();
  });

  it("allows empty descriptions for drafts", () => {
    const result = validateEvent(
      validValues({ description: "" }),
      "draft",
    );

    expect(result.valid).toBe(true);
  });

  it("rejects descriptions over 10000 characters", () => {
    const result = validateEvent(
      validValues({
        description: "A".repeat(10001),
      }),
      "draft",
    );

    expect(result.errors.description).toBeDefined();
  });

  it("requires a location and category", () => {
    const result = validateEvent(
      validValues({
        location: "",
        category: "",
      }),
      "published",
    );

    expect(result.errors.location).toBeDefined();
    expect(result.errors.category).toBeDefined();
  });

  it("rejects an end time before the start", () => {
    const result = validateEvent(
      validValues({
        endsAt: "2026-12-10T09:00",
      }),
      "published",
    );

    expect(result.errors.endsAt).toBeDefined();
  });

  it("rejects equal start and end times", () => {
    const result = validateEvent(
      validValues({
        endsAt: "2026-12-10T10:00",
      }),
      "published",
    );

    expect(result.valid).toBe(false);
  });

  it("rejects HTTP registration links", () => {
    const result = validateEvent(
      validValues({
        registrationUrl: "http://example.com",
      }),
      "published",
    );

    expect(result.errors.registrationUrl).toBeDefined();
  });

  it("accepts HTTPS registration links", () => {
    const result = validateEvent(
      validValues({
        registrationUrl: "https://example.com/register",
      }),
      "published",
    );

    expect(result.valid).toBe(true);
  });

  it("rejects registration URLs with credentials", () => {
    const result = validateEvent(
      validValues({
        registrationUrl: "https://user:pass@example.com",
      }),
      "published",
    );

    expect(result.errors.registrationUrl).toBeDefined();
  });
});

describe("Beirut timezone conversion", () => {
  it("converts winter time using UTC+2", () => {
    expect(
      beirutLocalToIso("2026-01-15T12:00"),
    ).toBe("2026-01-15T10:00:00.000Z");
  });

  it("converts summer time using UTC+3", () => {
    expect(
      beirutLocalToIso("2026-07-15T12:00"),
    ).toBe("2026-07-15T09:00:00.000Z");
  });

  it("rejects invalid calendar dates", () => {
    expect(
      beirutLocalToIso("2026-02-30T12:00"),
    ).toBeNull();
  });

  it("rejects nonexistent DST times", () => {
    expect(
      beirutLocalToIso("2026-03-29T00:30"),
    ).toBeNull();
  });

  it("rejects ambiguous DST times", () => {
    expect(
      beirutLocalToIso("2026-10-24T23:30"),
    ).toBeNull();
  });

  it("rejects invalid input formats", () => {
    expect(
      beirutLocalToIso("invalid"),
    ).toBeNull();
  });
});

describe("Event form parsing", () => {
  it("trims submitted values", () => {
    const form = new FormData();

    form.set("title", "  Workshop  ");
    form.set("location", "  AUB  ");

    const result = getEventValues(form);

    expect(result.title).toBe("Workshop");
    expect(result.location).toBe("AUB");
  });

  it("handles missing form fields", () => {
    const result = getEventValues(new FormData());

    expect(result.title).toBe("");
    expect(result.description).toBe("");
  });
});
