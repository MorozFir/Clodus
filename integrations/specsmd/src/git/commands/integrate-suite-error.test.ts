// EN: Tests of story suite-error-rolls-back (AC-1, AC-2): an error thrown by the suite step of `aidlc-git integrate` after
// EN: the merge is handled like a failed suite (the topic branch returns to the pre-merge commit, the bolt worktree and
// EN: branch stay), and a rerun runs the suite before the bolt branch is removed. The error is triggered by an invalid
// EN: `AIDLC_GATE_COMMAND_TIMEOUT_MS` in the environment of the command. Temporary repositories with real git.
// RU: Тесты истории suite-error-rolls-back (AC-1, AC-2): ошибка, выброшенная шагом набора проверок `aidlc-git integrate`
// RU: после слияния, обрабатывается как неудачный набор (ветка topic возвращается к коммиту до слияния, worktree и ветка
// RU: болта остаются), а повторный запуск выполняет набор до удаления ветки болта. Ошибку вызывает неверное значение
// RU: `AIDLC_GATE_COMMAND_TIMEOUT_MS` в окружении команды. Временные репозитории с настоящим git.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import {
  BOLT_ID,
  INTENT_ID,
  WORK_BRANCH,
  hasBranch,
  headOf,
  makeRealTempDir,
  makeWorkEnv,
  parentsOf,
  porcelain,
  runGitCli,
  worktreeOf,
  type CliRun,
  type WorkEnv,
} from "../test-helpers.js";
import { TERMINAL_ENV, suiteConfigLines } from "../suite/test-helpers.js";

afterEach(cleanupTempDirs);

// EN: A value of the command timeout that the suite step rejects: it is not a number of milliseconds.
// RU: Значение таймаута команд, которое шаг набора отвергает: это не число миллисекунд.
const INVALID_TIMEOUT = "not-a-number";

// EN: Probe run as a suite command in the topic worktree: records the HEAD of its directory and whether the bolt branch
// EN: and a worktree of that branch still exist at the moment of the call.
// RU: Проба, выполняемая как команда набора в worktree topic: записывает HEAD своего каталога и то, существуют ли еще
// RU: ветка болта и worktree этой ветки в момент вызова.
const WITNESS_SCRIPT = [
  '"use strict";',
  'const { appendFileSync } = require("node:fs");',
  'const { execFileSync } = require("node:child_process");',
  "const [log, branch] = process.argv.slice(2);",
  "const git = (...args) => {",
  "  try {",
  '    return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();',
  "  } catch {",
  "    return null;",
  "  }",
  "};",
  'const worktrees = git("worktree", "list", "--porcelain") ?? "";',
  "appendFileSync(",
  "  log,",
  "  JSON.stringify({",
  '    head: git("rev-parse", "HEAD"),',
  '    branch: git("rev-parse", "--verify", "--quiet", "refs/heads/" + branch) !== null,',
  '    worktree: worktrees.split("\\n").includes("branch refs/heads/" + branch),',
  '  }) + "\\n",',
  ");",
  "",
].join("\n");

interface WitnessCall {
  readonly head: string | null;
  readonly branch: boolean;
  readonly worktree: boolean;
}

interface Witness {
  readonly command: string[];
  calls(): WitnessCall[];
}

// EN: Creates the witness probe and its empty call log in a temporary directory outside any repository.
// RU: Создает пробу-свидетеля и ее пустой журнал вызовов во временном каталоге вне любого репозитория.
function makeWitness(): Witness {
  const dir = makeRealTempDir("aidlc-suite-witness-");
  const script = join(dir, "witness.cjs");
  const log = join(dir, "calls.jsonl");
  writeFileSync(script, WITNESS_SCRIPT);
  return {
    command: [process.execPath, script, log, WORK_BRANCH],
    calls: () =>
      existsSync(log)
        ? readFileSync(log, "utf8")
            .split("\n")
            .filter((line) => line !== "")
            .map((line) => JSON.parse(line) as WitnessCall)
        : [],
  };
}

function runIntegrate(env: WorkEnv, timeout: string): Promise<CliRun> {
  return runGitCli(
    env.topicDir,
    ["integrate", "--intent", INTENT_ID, "--bolt", BOLT_ID],
    { ...TERMINAL_ENV, AIDLC_GATE_COMMAND_TIMEOUT_MS: timeout },
    env.deps,
  );
}

function isIntact(env: WorkEnv): boolean {
  return (
    existsSync(env.workDir) &&
    worktreeOf(env.repo, WORK_BRANCH) === env.workDir &&
    hasBranch(env.repo, WORK_BRANCH)
  );
}

describe("integrate with an error in the suite step", () => {
  it("suite-error-rolls-back#AC-1 suite step error after the merge returns the topic branch to the pre-merge commit and keeps the bolt worktree and branch", async () => {
    const witness = makeWitness();
    const env = makeWorkEnv({
      configExtra: suiteConfigLines([witness.command]),
    });

    const run = await runIntegrate(env, INVALID_TIMEOUT);

    expect(run.code, run.err).not.toBe(0);
    expect(headOf(env.topicDir)).toBe(env.preMerge);
    expect(porcelain(env.topicDir)).toBe("");
    expect(isIntact(env)).toBe(true);
    expect(headOf(env.workDir)).toBe(env.workTip);
    expect(witness.calls()).toEqual([]);
  });

  it("suite-error-rolls-back#AC-2 rerun after a suite step error runs the suite before the bolt branch and worktree are removed", async () => {
    const witness = makeWitness();
    const env = makeWorkEnv({
      configExtra: suiteConfigLines([witness.command]),
    });
    const first = await runIntegrate(env, INVALID_TIMEOUT);
    expect(first.code, first.err).not.toBe(0);
    expect(witness.calls()).toEqual([]);

    const second = await runIntegrate(env, "60000");

    expect(second.code, second.err).toBe(0);
    const calls = witness.calls();
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ branch: true, worktree: true });
    const merge = headOf(env.topicDir);
    expect(calls[0]?.head).toBe(merge);
    expect(parentsOf(env.topicDir, merge)).toEqual([env.preMerge, env.workTip]);
    expect(existsSync(env.workDir)).toBe(false);
    expect(worktreeOf(env.repo, WORK_BRANCH)).toBeUndefined();
    expect(hasBranch(env.repo, WORK_BRANCH)).toBe(false);
  });
});
