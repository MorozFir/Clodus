import { defineConfig } from "vitest/config";

// EN: Config of the system scope tests: no package build in the global setup, the tests use fakes and temp dirs.
// RU: Конфигурация тестов системного уровня: без сборки пакета в глобальной подготовке, тесты используют подделки и временные каталоги.
export default defineConfig({
  root: new URL("../../", import.meta.url).pathname,
  test: {
    include: ["test/system/**/*.test.ts"],
    testTimeout: 30_000,
  },
});
