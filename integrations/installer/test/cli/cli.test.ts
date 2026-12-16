// EN: Acceptance tests of the `clodus` command line: help, unknown subcommand, version (story package-layout).
// RU: Приемочные тесты командной строки `clodus`: справка, неизвестная подкоманда, версия (история package-layout).
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, inject, test } from "vitest";
import { packageVersion } from "../../src/cli/version.js";
import { INSTALLER_DIR, readInstallerPackageJson } from "./paths.js";

interface CliResult {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

// EN: Runs the bin declared in package.json with node, after asserting that the package compiled.
// RU: Запускает bin из package.json через node, предварительно проверив, что пакет скомпилирован.
function runClodus(args: readonly string[]): CliResult {
  const compile = inject("installerCompile");
  expect(compile.status, compile.output).toBe(0);
  const bin = readInstallerPackageJson().bin.clodus;
  expect(bin, "package.json bin.clodus").toBeTypeOf("string");
  const result = spawnSync(
    process.execPath,
    [join(INSTALLER_DIR, bin ?? ""), ...args],
    { cwd: INSTALLER_DIR, encoding: "utf8", timeout: 30_000 },
  );
  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}

describe("package-layout", () => {
  test("AC-2 help lists the four subcommands", () => {
    // EN: Act.
    // RU: Действие.
    const result = runClodus(["--help"]);

    // EN: Assert: success and every subcommand is named as a word.
    // RU: Проверка: успех и каждая подкоманда названа отдельным словом.
    expect(result.status, result.stderr).toBe(0);
    for (const name of ["install", "upgrade", "doctor", "uninstall"]) {
      expect(result.stdout).toMatch(new RegExp(`(^|[^a-z-])${name}([^a-z-]|$)`, "m"));
    }
  });

  test.each(["frobnicate", "instal", "remove"])(
    "AC-2 unknown subcommand %s exits with code 2",
    (name) => {
      const result = runClodus([name]);

      // EN: Usage error: exit code 2 and the offending word on stderr.
      // RU: Ошибка использования: код выхода 2 и неверное слово в stderr.
      expect(result.status).toBe(2);
      expect(result.stderr).toContain(name);
    },
  );

  test("AC-3 --version prints the package.json version", () => {
    const expected = readInstallerPackageJson().version;

    const result = runClodus(["--version"]);

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout.trim()).toBe(expected);
  });

  test("AC-3 packageVersion returns the package.json version", () => {
    const expected = readInstallerPackageJson().version;

    expect(expected).toMatch(/^\d+\.\d+\.\d+/);
    expect(packageVersion()).toBe(expected);
  });
});
