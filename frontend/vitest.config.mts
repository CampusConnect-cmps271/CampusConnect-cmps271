import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// SCRUM-67: the planner's date and time code must not depend on the
// machine's zone, so its tests also run under UTC and Asia/Beirut. So do the
// Beirut times of messages and notifications (SCRUM-304).
const plannerTests = [
  "modules/planner/**/*.test.ts",
  "lib/campus-time.test.ts",
  "modules/messaging/format.test.ts",
  "modules/notifications/format.test.ts",
];

export default defineConfig({
  test: {
    environment: "node",
    projects: [
      {
        extends: true,
        test: { name: "unit", include: ["lib/**/*.test.ts", "modules/**/*.test.ts", "tests/**/*.test.ts"] },
      },
      { extends: true, test: { name: "planner TZ=UTC", include: plannerTests, env: { TZ: "UTC" } } },
      { extends: true, test: { name: "planner TZ=Asia/Beirut", include: plannerTests, env: { TZ: "Asia/Beirut" } } },
    ],
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./", import.meta.url)),
      // Tests load module barrels, which re-export files marked server-only.
      // Outside Next's server bundle that import throws, so tests get the
      // package's own empty build instead (SCRUM-238).
      "server-only": fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url)),
    },
  },
});
