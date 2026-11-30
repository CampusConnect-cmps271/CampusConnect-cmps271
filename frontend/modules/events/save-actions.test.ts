
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: mocks.createClient,
}));

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}));

import {
  changeEventSaveAction,
  type EventSaveState,
} from "./save-actions";

const EVENT_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "22222222-2222-4222-8222-222222222222";

const initialState: EventSaveState = {
  success: false,
  message: "",
  saved: null,
  reminderEnabled: null,
  minutesBefore: null,
  version: 0,
};

type QueryResult = {
  data?: unknown;
  error?: { code?: string; message: string } | null;
};

function createQuery(result: QueryResult = { error: null }) {
  const query = {
    select: vi.fn(() => query),
    eq: vi.fn(() => query),
    insert: vi.fn(async () => result),
    delete: vi.fn(() => query),
    update: vi.fn(() => query),
    maybeSingle: vi.fn(async () => result),
    then: (
      resolve: (value: QueryResult) => unknown,
      reject?: (reason: unknown) => unknown,
    ) => Promise.resolve(result).then(resolve, reject),
  };

  return query;
}

function createSetup({
  authenticated = true,
  eventResult = {
    data: { id: EVENT_ID, status: "published" },
    error: null,
  } as QueryResult,
  savedResult = {
    data: {
      student_id: USER_ID,
      reminder_enabled: true,
      reminder_minutes_before: 60,
    },
    error: null,
  } as QueryResult,
} = {}) {
  const eventQuery = createQuery(eventResult);
  const savedQuery = createQuery(savedResult);

  const from = vi.fn((table: string) => {
    if (table === "events") return eventQuery;
    if (table === "saved_events") return savedQuery;
    throw new Error(`Unexpected table: ${table}`);
  });

  const getUser = vi.fn(async () => ({
    data: {
      user: authenticated ? { id: USER_ID } : null,
    },
    error: null,
  }));

  mocks.createClient.mockResolvedValue({
    auth: { getUser },
    from,
  });

  return {
    from,
    getUser,
    eventQuery,
    savedQuery,
  };
}

function makeForm(
  intent: string,
  options: {
    eventId?: string;
    reminderEnabled?: boolean;
    minutesBefore?: string;
  } = {},
) {
  const form = new FormData();

  form.set("eventId", options.eventId ?? EVENT_ID);
  form.set("intent", intent);

  if (options.reminderEnabled ?? true) {
    form.set("reminderEnabled", "on");
  }

  form.set("minutesBefore", options.minutesBefore ?? "60");

  return form;
}

async function submit(
  intent: string,
  options: Parameters<typeof makeForm>[1] = {},
) {
  return changeEventSaveAction(
    initialState,
    makeForm(intent, options),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Event save validation", () => {
  it("rejects invalid event IDs", async () => {
    const result = await submit("save", {
      eventId: "invalid",
    });

    expect(result.success).toBe(false);
    expect(result.message).toBe("Invalid event ID.");
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it("rejects unsupported actions", async () => {
    const result = await submit("invalid-action");

    expect(result.success).toBe(false);
    expect(result.message).toBe("Invalid action.");
  });

  it("rejects unauthenticated users", async () => {
    createSetup({ authenticated: false });

    const result = await submit("save");

    expect(result.success).toBe(false);
    expect(result.message).toContain("sign in");
  });

  it("rejects invalid reminder intervals", async () => {
    createSetup();

    const result = await submit("save", {
      minutesBefore: "999",
    });

    expect(result.success).toBe(false);
    expect(result.message).toBe(
      "Select a valid reminder time.",
    );
  });

  it("allows all supported reminder intervals", async () => {
    for (const minutes of ["0", "15", "30", "60", "120", "1440"]) {
      createSetup();

      const result = await submit("save", {
        minutesBefore: minutes,
      });

      expect(result.success).toBe(true);
      expect(result.minutesBefore).toBe(Number(minutes));
    }
  });
});

describe("Saving events", () => {
  it("saves a published event successfully", async () => {
    const { savedQuery, eventQuery } = createSetup();

    const result = await submit("save");

    expect(result.success).toBe(true);
    expect(result.saved).toBe(true);
    expect(result.reminderEnabled).toBe(true);
    expect(result.minutesBefore).toBe(60);

    expect(eventQuery.maybeSingle).toHaveBeenCalled();

    expect(savedQuery.insert).toHaveBeenCalledWith({
      student_id: USER_ID,
      event_id: EVENT_ID,
      reminder_enabled: true,
      reminder_minutes_before: 60,
    });

    expect(mocks.revalidatePath).toHaveBeenCalledWith(
      `/events/${EVENT_ID}`,
    );
  });

  it("allows saving without a reminder", async () => {
    const { savedQuery } = createSetup();

    const result = await submit("save", {
      reminderEnabled: false,
      minutesBefore: "30",
    });

    expect(result.success).toBe(true);
    expect(result.reminderEnabled).toBe(false);

    expect(savedQuery.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        reminder_enabled: false,
        reminder_minutes_before: 30,
      }),
    );
  });

  it("rejects unavailable events", async () => {
    const { savedQuery } = createSetup({
      eventResult: {
        data: null,
        error: null,
      },
    });

    const result = await submit("save");

    expect(result.success).toBe(false);
    expect(result.message).toBe(
      "This event is not available to save.",
    );
    expect(savedQuery.insert).not.toHaveBeenCalled();
  });

  it("rejects events already saved", async () => {
    createSetup({
      savedResult: {
        data: null,
        error: {
          code: "23505",
          message: "Duplicate key",
        },
      },
    });

    const result = await submit("save");

    expect(result.success).toBe(false);
    expect(result.message).toBe(
      "This event is already saved.",
    );
  });

  it("rejects events failing database constraints", async () => {
    for (const code of ["23514", "23503"]) {
      createSetup({
        savedResult: {
          data: null,
          error: {
            code,
            message: "Constraint violation",
          },
        },
      });

      const result = await submit("save");

      expect(result.success).toBe(false);
      expect(result.message).toContain(
        "Only upcoming published events",
      );
    }
  });

  it("handles database failures safely", async () => {
    createSetup({
      eventResult: {
        data: null,
        error: {
          message: "Database unavailable",
        },
      },
    });

    const result = await submit("save");

    expect(result.success).toBe(false);
    expect(result.message).toBe(
      "Could not update this event. Please try again.",
    );
  });
});

describe("Unsaving events", () => {
  it("removes a saved event", async () => {
    const { savedQuery } = createSetup();

    const result = await submit("unsave");

    expect(result.success).toBe(true);
    expect(result.saved).toBe(false);
    expect(result.reminderEnabled).toBe(false);

    expect(savedQuery.delete).toHaveBeenCalled();
    expect(savedQuery.eq).toHaveBeenCalledWith(
      "student_id",
      USER_ID,
    );
    expect(savedQuery.eq).toHaveBeenCalledWith(
      "event_id",
      EVENT_ID,
    );

    expect(mocks.revalidatePath).toHaveBeenCalledWith(
      `/events/${EVENT_ID}`,
    );
  });

  it("does not require reminder values when unsaving", async () => {
    createSetup();

    const result = await submit("unsave", {
      minutesBefore: "invalid",
    });

    expect(result.success).toBe(true);
    expect(result.saved).toBe(false);
  });

  it("handles an unsave database failure", async () => {
    createSetup({
      savedResult: {
        data: null,
        error: {
          message: "Delete failed",
        },
      },
    });

    const result = await submit("unsave");

    expect(result.success).toBe(false);
    expect(result.message).toContain(
      "Could not update this event",
    );
  });
});

describe("Reminder preferences", () => {
  it("updates reminder preferences", async () => {
    const { savedQuery } = createSetup();

    const result = await submit("preferences", {
      minutesBefore: "120",
    });

    expect(result.success).toBe(true);
    expect(result.saved).toBe(true);
    expect(result.reminderEnabled).toBe(true);
    expect(result.minutesBefore).toBe(120);

    expect(savedQuery.update).toHaveBeenCalledWith({
      reminder_enabled: true,
      reminder_minutes_before: 120,
    });
  });

  it("disables reminders without unsaving", async () => {
    const { savedQuery } = createSetup();

    const result = await submit("preferences", {
      reminderEnabled: false,
    });

    expect(result.success).toBe(true);
    expect(result.saved).toBe(true);
    expect(result.reminderEnabled).toBe(false);

    expect(savedQuery.update).toHaveBeenCalledWith(
      expect.objectContaining({
        reminder_enabled: false,
      }),
    );

    expect(savedQuery.delete).not.toHaveBeenCalled();
  });

  it("rejects preference changes for events not saved", async () => {
    createSetup({
      savedResult: {
        data: null,
        error: null,
      },
    });

    const result = await submit("preferences");

    expect(result.success).toBe(false);
    expect(result.message).toBe(
      "Save this event before setting a reminder.",
    );
  });

  it("handles reminder update failures", async () => {
    createSetup({
      savedResult: {
        data: null,
        error: {
          message: "Update failed",
        },
      },
    });

    const result = await submit("preferences");

    expect(result.success).toBe(false);
    expect(result.message).toContain(
      "Could not update this event",
    );
  });
});
