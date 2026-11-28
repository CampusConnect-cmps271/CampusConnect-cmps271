import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "modules/**/*.test.ts",
      "modules/**/*.test.tsx",
      "lib/**/*.test.ts",
      "lib/**/*.test.tsx",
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
  // Same aliases as vitest.config.mts, so tests that import "@/..." and load
  // module barrels (which re-export server-only files) run here too.
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./", import.meta.url)),
      "server-only": fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url)),
    },
  },
});
