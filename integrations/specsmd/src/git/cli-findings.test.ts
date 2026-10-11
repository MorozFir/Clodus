// EN: Repro tests of cli-entrypoint-and-exit-codes EC-1: every command, id new of every kind included,
// EN: run outside a git repository exits 3 with the reason.
// RU: Тесты воспроизведения cli-entrypoint-and-exit-codes EC-1: любая команда, включая id new любого вида,
// RU: запущенная вне git-репозитория, завершается с кодом 3 и причиной.
import { dirname } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, makeTempDir } from "../shared/test-helpers.js";
import { runGitCli } from "./test-helpers.js";

afterEach(cleanupTempDirs);

// EN: A directory outside any git repository; the ceiling stops git from searching parent directories.
// RU: Каталог вне любого git-репозитория; ограничитель не дает git искать в родительских каталогах.
function outsideRepo(): { cwd: string; env: NodeJS.ProcessEnv } {
  const cwd = makeTempDir("aidlc-nogit-");
  return { cwd, env: { GIT_CEILING_DIRECTORIES: dirname(cwd) } };
}

describe("aidlc-git outside a git repository", () => {
  it.each([
    { label: "id new --kind intent", kind: "intent" },
    { label: "id new --kind unit", kind: "unit" },
    { label: "id new --kind story", kind: "story" },
  ])(
    "cli-entrypoint-and-exit-codes EC-1 $label exits 3 with the reason and prints no id",
    async ({ kind }) => {
      const { cwd, env } = outsideRepo();
      const result = await runGitCli(
        cwd,
        ["id", "new", "--kind", kind, "--slug", "naming"],
        env,
      );
      expect(result.code).toBe(3);
      expect(result.err).toMatch(/git repository/i);
      expect(result.out).not.toContain("naming");
    },
  );
});
