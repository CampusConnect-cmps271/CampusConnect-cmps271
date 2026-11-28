import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // SCRUM-238: import a module through its public entry, never a file inside
    // it. Allowed: "@/modules/<name>", the client-safe "@/modules/<name>/client",
    // and CSS modules. Tests may reach into a module to test its internals.
    files: ["**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"],
    ignores: ["tests/**", "**/*.test.*", "**/*.spec.*", "**/*.bench.*"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^@/modules/[^/]+/(?!client$)(?!.*\\.module\\.css$).+$",
              message:
                'Import the module through its public entry: "@/modules/<name>", or "@/modules/<name>/client" from a Client Component (README, Import rules).',
            },
          ],
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
