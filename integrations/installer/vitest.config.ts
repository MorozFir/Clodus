import { defineConfig } from "vitest/config";

// EN: Tests of the installer package live in test/; the global setup builds the package once before the run.
// RU: Тесты пакета установщика расположены в test/; глобальная подготовка один раз собирает пакет перед запуском.
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    exclude: ["dist/**", "node_modules/**"],
    globalSetup: ["test/cli/global-setup.ts"],
    testTimeout: 60_000,
    hookTimeout: 60_000,
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts", "src/**/test-helpers.ts", "src/bin/**"],
      reporter: ["text-summary", "text", "lcov"],
      thresholds: {
        lines: 20,
        statements: 20,
        functions: 20,
        branches: 20,
      },
    },
  },
});
