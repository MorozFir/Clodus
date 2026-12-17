// EN: Repro tests of review finding f-69a49d4b5915 (short-bolt-branches#AC-4): a bolt started by the previous branch
// EN: model has the work branch `<topic>--construction--<bolt-segment>--<intent-id>` with its own worktree, and its
// EN: `git:` block lives only there; `bolt start` with and without `--isolated` refuses it with exit 3 "already
// EN: started" naming that branch, and creates nothing. Temporary repositories with real git.
// RU: Тесты-воспроизведения замечания ревью f-69a49d4b5915 (short-bolt-branches#AC-4): у болта, начатого в прежней
// RU: модели веток, есть рабочая ветка `<topic>--construction--<сегмент болта>--<id интента>` со своим worktree, и его
// RU: блок `git:` есть только там; `bolt start` с `--isolated` и без него отклоняет его с кодом 3 "already started" с
// RU: именем этой ветки и ничего не создает. Временные репозитории с настоящим git.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  PLANNED_BOLT,
  TOPIC_X,
  boltFileOf,
  commitAll,
  headsAndWorktrees,
  makeTopicEnv,
  plannedBoltMd,
  porcelain,
  runGitCli,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const LEGACY_BRANCH = `${TOPIC_X}--construction--core-naming--${INTENT_ID}`;

describe("bolt start of a bolt started on its old work branch", () => {
  it.each([
    { label: "with --isolated", args: ["--isolated"] },
    { label: "without --isolated", args: [] },
  ])(
    "short-bolt-branches#AC-4 bolt start $label of a bolt whose old work branch exists exits 3 already started naming that branch and creates nothing",
    async ({ args }) => {
      // EN: Arrange: the old work branch of the bolt with a worktree holding the old-form block of the started bolt;
      // EN: the topic tip and the topic work tree still hold the planned record without a block.
      // RU: Подготовка: старая рабочая ветка болта с worktree, где лежит блок старой формы начатого болта; вершина
      // RU: topic и рабочее дерево topic по-прежнему содержат запланированную запись без блока.
      const env = makeTopicEnv();
      const legacyDir = join(env.root, LEGACY_BRANCH.replaceAll("/", "-"));
      gitSync(
        env.repo,
        "worktree",
        "add",
        "-q",
        "-b",
        LEGACY_BRANCH,
        legacyDir,
        TOPIC_X,
      );
      writeFiles(legacyDir, {
        [boltFileOf(PLANNED_BOLT)]: plannedBoltMd(PLANNED_BOLT, {
          status: "in-progress",
          git: {
            provider: "git",
            branch: LEGACY_BRANCH,
            worktree: legacyDir,
            base_commit: env.tip,
            integrated_commit: null,
          },
        }),
      });
      commitAll(legacyDir, "docs(core): start the bolt");
      const before = headsAndWorktrees(env.repo);
      const rootEntries = readdirSync(env.root).sort();
      const topicRecord = readFileSync(
        join(env.topicDir, boltFileOf(PLANNED_BOLT)),
      );
      // EN: Act.
      // RU: Действие.
      const run = await runGitCli(
        env.topicDir,
        ["bolt", "start", PLANNED_BOLT, ...args],
        {},
        env.deps,
      );
      // EN: Assert: exit 3 already started naming the old branch; refs, worktrees and the topic work tree unchanged.
      // RU: Проверка: код 3 already started с именем старой ветки; ссылки, worktree и рабочее дерево topic не изменены.
      expect(run.code, run.err).toBe(3);
      expect(run.err).toMatch(/already started/i);
      expect(run.err).toContain(LEGACY_BRANCH);
      expect(headsAndWorktrees(env.repo)).toEqual(before);
      expect(readdirSync(env.root).sort()).toEqual(rootEntries);
      expect(porcelain(env.topicDir)).toBe("");
      expect(
        readFileSync(join(env.topicDir, boltFileOf(PLANNED_BOLT))).equals(
          topicRecord,
        ),
      ).toBe(true);
    },
  );
});
