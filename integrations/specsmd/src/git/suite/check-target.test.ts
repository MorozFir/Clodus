// EN: Tests of story suite-configuration (AC-2): the default suite of this repository tests the separate Go module
// EN: `bench/search`, which the root `go test ./...` does not reach. A dry run (`make -n check`) lists the commands of
// EN: the target without running them.
// RU: Тесты истории suite-configuration (AC-2): набор проверок этого репозитория по умолчанию тестирует отдельный
// RU: Go-модуль `bench/search`, до которого не доходит корневой `go test ./...`. Пробный запуск (`make -n check`)
// RU: выводит команды цели, не выполняя их.
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { REPOSITORY_ROOT, gitTestEnv } from "../../shared/test-helpers.js";
import { loadGitConfig } from "../config/config.js";

const GO_TEST_RACE_ALL = /\bgo\b(\s+-C\s+\S+)?\s+test\b.*\s-race\b.*\.\/\.\.\./;

// EN: Commands printed by `make -n <target>`, with continued lines joined; `null` with the reason when make fails.
// RU: Команды, выведенные `make -n <target>`, с объединенными строками продолжения; `null` с причиной при сбое make.
function dryRun(target: string): { lines: string[] | null; reason: string } {
  const result = spawnSync("make", ["-n", target], {
    cwd: REPOSITORY_ROOT,
    encoding: "utf8",
    env: gitTestEnv(),
  });
  if (result.status !== 0) {
    return {
      lines: null,
      reason: `make -n ${target} exited ${String(result.status)}: ${result.error?.message ?? result.stderr}`,
    };
  }
  return {
    lines: result.stdout.replace(/\\\n/g, " ").split("\n"),
    reason: "",
  };
}

// EN: True when a printed command runs `go test -race ./...` inside `bench/search`: in one line (`cd bench/search && ...`,
// EN: `go -C bench/search test ...`) or inside a sub-make that entered the directory `bench/search`.
// RU: Истина, если выведенная команда выполняет `go test -race ./...` внутри `bench/search`: в одной строке
// RU: (`cd bench/search && ...`, `go -C bench/search test ...`) или внутри вложенного make, вошедшего в каталог
// RU: `bench/search`.
function testsBenchSearch(lines: readonly string[]): boolean {
  let inside = false;
  for (const line of lines) {
    const entering = /Entering directory '(.*)'/.exec(line);
    if (entering !== null) {
      inside = /(^|\/)bench\/search$/.test(entering[1] ?? "");
      continue;
    }
    if (/Leaving directory/.test(line)) {
      inside = false;
      continue;
    }
    if (!GO_TEST_RACE_ALL.test(line)) {
      continue;
    }
    if (inside || /(^|[\s=/"'])bench\/search\b/.test(line)) {
      return true;
    }
  }
  return false;
}

describe("make check of the default suite", () => {
  it("suite-configuration AC-2 make -n check tests bench/search with go test -race ./...", () => {
    const { lines, reason } = dryRun("check");
    expect(lines, reason).not.toBeNull();
    expect(testsBenchSearch(lines ?? []), (lines ?? []).join("\n")).toBe(
      true,
    );
  });

  it("suite-configuration AC-2 the suite of this repository runs make check", async () => {
    const config = await loadGitConfig(REPOSITORY_ROOT);
    const suite = (config as unknown as { suite?: { commands?: unknown } })
      .suite;
    const commands = Array.isArray(suite?.commands) ? suite.commands : [];
    expect(commands).toContainEqual(["make", "check"]);
  });
});
