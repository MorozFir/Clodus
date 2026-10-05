import { defineConfig } from "vitest/config";

// EN: Unit tests are co-located in src/; end-to-end tests live in test/.
// RU: Модульные тесты расположены рядом с кодом в src/; сквозные тесты - в test/.
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "test/**/*.test.ts"],
    exclude: ["dist/**", "node_modules/**", "testdata/**"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts", "src/**/test-helpers.ts", "src/bin/**"],
      reporter: ["text-summary", "text", "lcov"],
      thresholds: {
        lines: 80,
        statements: 80,
        functions: 80,
        branches: 75,
      },
    },
  },
});
