// EN: Repro test of cli-entrypoint-and-exit-codes AC-4: a missing build is reported with GIT_EXIT.ERROR,
// EN: not with an exit code that commands use for their results.
// RU: Тест воспроизведения cli-entrypoint-and-exit-codes AC-4: отсутствующая сборка сообщается кодом GIT_EXIT.ERROR,
// RU: а не кодом, которым команды сообщают свои результаты.
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  PACKAGE_ROOT,
  cleanupTempDirs,
  gitSync,
  makeExecutable,
  makeTempDir,
} from "../shared/test-helpers.js";

afterEach(cleanupTempDirs);

const LAUNCHER = join(PACKAGE_ROOT, "bin", "aidlc-git");

// EN: Repository with a copy of the launcher and no `dist` directory, as in a work tree before `npm ci`.
// RU: Репозиторий с копией launcher и без каталога `dist`, как в рабочем дереве до `npm ci`.
function makeUnbuiltProject(): string {
  const root = makeTempDir("aidlc-git-nobuild-");
  gitSync(root, "init", "-q", "-b", "main");
  const bin = join(root, "integrations", "specsmd", "bin");
  mkdirSync(bin, { recursive: true });
  copyFileSync(LAUNCHER, join(bin, "aidlc-git"));
  makeExecutable(join(bin, "aidlc-git"));
  return root;
}

describe("aidlc-git launcher without a build", () => {
  it("cli-entrypoint-and-exit-codes AC-4 a missing dist exits 1 (GIT_EXIT.ERROR) with the npm ci hint on stderr", () => {
    const root = makeUnbuiltProject();
    const run = spawnSync(
      join(root, "integrations", "specsmd", "bin", "aidlc-git"),
      ["id", "check", "--kind", "intent", "--id", "alpha-1a2b3c4d"],
      { cwd: root, encoding: "utf8", env: process.env },
    );
    expect(run.status).toBe(1);
    expect(run.stdout).toBe("");
    expect(run.stderr).toContain('run "npm ci" at the repository root');
  });
});
