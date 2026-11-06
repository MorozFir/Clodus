// EN: Tests of story finish-refuses-dirty-pass (AC-1): `aidlc-git intent finish` that needs a suite run refuses a topic
// EN: worktree with uncommitted changes and names the files, so no suite result is recorded for a tip whose work tree
// EN: differs from it. Temporary repositories with real git; the suite commands are node probes.
// RU: Тесты истории finish-refuses-dirty-pass (AC-1): `aidlc-git intent finish`, которому нужен запуск набора проверок,
// RU: отклоняет worktree topic с незакоммиченными изменениями и называет файлы, поэтому для вершины, от которой рабочее
// RU: дерево отличается, результат набора не записывается. Временные репозитории с настоящим git; команды набора - пробы
// RU: node.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, writeFiles } from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  MERGE_REQUEST_PATH,
  completeTopic,
  headOf,
  makeDeliveryEnv,
  runGitCli,
} from "../test-helpers.js";
import {
  TERMINAL_ENV,
  makeSuiteProbe,
  resultFileOf,
  suiteConfigLines,
} from "../suite/test-helpers.js";

afterEach(cleanupTempDirs);

// EN: A tracked file of `completeTopic` that is modified, and a new file that is not tracked.
// RU: Отслеживаемый файл из `completeTopic`, который изменяется, и новый неотслеживаемый файл.
const MODIFIED = "src/feature.ts";
const UNTRACKED = "draft-plan.md";

describe("intent finish with uncommitted changes in the topic worktree", () => {
  it("finish-refuses-dirty-pass#AC-1 refuses with uncommitted changes, names the files, runs no suite command and records no result for the tip", async () => {
    const probe = makeSuiteProbe();
    const env = makeDeliveryEnv({
      configExtra: suiteConfigLines([probe.command("suite-on-dirty-tree")]),
    });
    completeTopic(env);
    const tip = headOf(env.topicDir);
    writeFiles(env.topicDir, {
      [MODIFIED]: "export const feature = 2;\n",
      [UNTRACKED]: "# Draft\n",
    });

    const run = await runGitCli(
      env.topicDir,
      ["intent", "finish", INTENT_ID],
      TERMINAL_ENV,
      env.deps,
    );

    expect(run.code, run.err).toBe(3);
    const text = `${run.err}\n${run.out}`;
    expect(text).toContain(MODIFIED);
    expect(text).toContain(UNTRACKED);
    expect(probe.calls()).toEqual([]);
    expect(existsSync(resultFileOf(env.topicDir, tip))).toBe(false);
    expect(existsSync(join(env.topicDir, MERGE_REQUEST_PATH))).toBe(false);
    expect(headOf(env.topicDir)).toBe(tip);
  });
});
