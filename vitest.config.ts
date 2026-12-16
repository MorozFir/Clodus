import { defineConfig } from "vitest/config";

// EN: Root configuration for commands run from the repository root (the `ts` profile of memory-bank/verification.yaml).
// EN: Tests come only from the workspace package; fixtures and checks under memory-bank/ are not collected. Coverage
// EN: options are root-level in project mode and mirror integrations/specsmd/vitest.config.ts.
// RU: Корневая конфигурация для команд из корня репозитория (профиль `ts` в memory-bank/verification.yaml). Тесты
// RU: берутся только из пакета рабочего пространства; фикстуры и проверки в memory-bank/ не собираются. Параметры
// RU: покрытия в режиме проектов задаются в корне и повторяют integrations/specsmd/vitest.config.ts.
export default defineConfig({
  test: {
    projects: ["integrations/specsmd", "integrations/installer"],
    coverage: {
      provider: "v8",
      include: ["integrations/specsmd/src/**/*.ts", "integrations/installer/src/**/*.ts"],
      exclude: [
        "integrations/specsmd/src/**/*.test.ts",
        "integrations/specsmd/src/**/test-helpers.ts",
        "integrations/specsmd/src/bin/**",
        "integrations/installer/src/**/*.test.ts",
      ],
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
