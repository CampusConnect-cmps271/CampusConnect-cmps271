import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "modules/**/*.test.ts",
      "modules/**/*.test.tsx",
      "lib/**/*.test.ts",
      "lib/**/*.test.tsx",
    ],
    exclude: [
      "modules/auth/session.test.ts",
      "modules/communities/schema.test.ts",
      "modules/communities/search.test.ts",
      "modules/communities/suggestions.test.ts",
      "modules/electives/candidate-query.test.ts",
      "modules/logging/api-metrics.test.ts",
      "modules/monitoring/cron-route.test.ts",
      "modules/reviews/actions.test.ts",
    ],
    coverage: {
      provider: "v8",
      include: [
        "modules/**/*.{ts,tsx}",
        "lib/**/*.{ts,tsx}",
        "app/**/actions.{ts,tsx}",
        "app/**/route.{ts,tsx}",
      ],
      exclude: [
        "**/*.test.{ts,tsx}",
        "**/*.spec.{ts,tsx}",
        "**/*.d.ts",
        "**/__tests__/**",
      ],
      reporter: ["text", "json-summary", "html"],
      reportsDirectory: "./coverage/unit",
    },
  },
});
