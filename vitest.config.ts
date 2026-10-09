import { defineConfig } from "vitest/config";

// EN: Test runs started at the repository root use the configuration of the TypeScript workspace package.
// RU: Запуски тестов из корня репозитория используют конфигурацию пакета рабочей области TypeScript.
export default defineConfig({
  test: {
    projects: ["integrations/specsmd"],
  },
});
