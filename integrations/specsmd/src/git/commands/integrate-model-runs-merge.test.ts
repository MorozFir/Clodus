// EN: Tests of story model-runs-merge-without-conflict (AC-1): run records of `memory-bank/bolts/<bolt>/model-runs.jsonl`
// EN: appended on the topic branch and on the bolt branch merge without a conflict when `aidlc-git integrate`, the step
// EN: that `aidlc-run finish` runs, integrates the bolt, and every record stays. The fixture repository carries the real
// EN: `.gitattributes` of this repository, so the merge uses the attributes the project ships.
// RU: Тесты истории model-runs-merge-without-conflict (AC-1): записи запусков в `memory-bank/bolts/<bolt>/model-runs.jsonl`,
// RU: добавленные в ветке topic и в ветке болта, сливаются без конфликта, когда `aidlc-git integrate` - шаг, который
// RU: выполняет `aidlc-run finish`, - интегрирует болт, и каждая запись сохраняется. Репозиторий фикстуры содержит
// RU: настоящий `.gitattributes` этого репозитория, поэтому слияние использует атрибуты, поставляемые проектом.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  REPOSITORY_ROOT,
  cleanupTempDirs,
  gitSync,
} from "../../shared/test-helpers.js";
import {
  BOLT_ID,
  INTENT_ID,
  WORK_BRANCH,
  hasBranch,
  headOf,
  makeWorkEnv,
  parentsOf,
  runGitCli,
  writeAndCommit,
} from "../test-helpers.js";
import { TERMINAL_ENV } from "../suite/test-helpers.js";

afterEach(cleanupTempDirs);

const RUNS_PATH = `memory-bank/bolts/${BOLT_ID}/model-runs.jsonl`;

// EN: One run record line as the coordinator appends it.
// RU: Одна строка записи запуска в том виде, в каком ее добавляет координатор.
function record(run: string, role: string): string {
  return JSON.stringify({
    schema: "aidlc-model-run/v1",
    bolt: BOLT_ID,
    run,
    role,
    model: "model-a",
    started: "2026-11-06T12:00:00Z",
  });
}

const BASE = record("run-base", "test-author");
const ON_TOPIC = record("run-topic", "coordinator");
const ON_BOLT = record("run-bolt", "implementer");

function lines(text: string): string[] {
  return text.split("\n").filter((line) => line !== "");
}

describe("run records under the repository .gitattributes", () => {
  it("model-runs-merge-without-conflict#AC-1 records from both branches merge without a conflict and all records stay", async () => {
    const attributes = readFileSync(
      join(REPOSITORY_ROOT, ".gitattributes"),
      "utf8",
    );
    const env = makeWorkEnv({
      files: {
        ".gitattributes": attributes,
        [RUNS_PATH]: `${BASE}\n`,
      },
    });
    expect(gitSync(env.topicDir, "show", "HEAD:.gitattributes")).toBe(
      attributes.trimEnd(),
    );
    const boltTip = writeAndCommit(
      env.workDir,
      { [RUNS_PATH]: `${BASE}\n${ON_BOLT}\n` },
      "chore(core): record model runs of the bolt",
    );
    const preMerge = writeAndCommit(
      env.topicDir,
      { [RUNS_PATH]: `${BASE}\n${ON_TOPIC}\n` },
      `chore(${INTENT_ID}): record model runs of bolt ${BOLT_ID}`,
    );

    const run = await runGitCli(
      env.topicDir,
      ["integrate", "--intent", INTENT_ID, "--bolt", BOLT_ID],
      TERMINAL_ENV,
      env.deps,
    );

    expect(run.code, `${run.err}\n${run.out}`).toBe(0);
    const merge = headOf(env.topicDir);
    expect(parentsOf(env.topicDir, merge)).toEqual([preMerge, boltTip]);
    const merged = lines(gitSync(env.topicDir, "show", `HEAD:${RUNS_PATH}`));
    expect([...merged].sort()).toEqual([BASE, ON_BOLT, ON_TOPIC].sort());
    expect(merged[0]).toBe(BASE);
    expect(hasBranch(env.repo, WORK_BRANCH)).toBe(false);
  });
});
