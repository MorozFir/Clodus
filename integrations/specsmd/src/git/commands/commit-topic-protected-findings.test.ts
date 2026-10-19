// EN: Repro tests of review finding f-17ef6e6127d1 (remove-stage-branches#AC-5): `aidlc-git commit --stage inception`
// EN: or `--stage operations` on a protected branch (dev, main) is refused with exit 3 naming the recorded topic branch
// EN: of the intent, and nothing is committed. Temporary repositories with real git.
// RU: Тесты-воспроизведения замечания ревью f-17ef6e6127d1 (remove-stage-branches#AC-5): `aidlc-git commit --stage
// RU: inception` или `--stage operations` на защищенной ветке (dev, main) отклоняется с кодом 3 с именем записанной
// RU: ветки topic интента, и ничего не коммитится. Временные репозитории с настоящим git.
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  TOPIC_X,
  headOf,
  makeTopicEnv,
  porcelain,
  runGitCli,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const INTENT_DIR = `memory-bank/intents/${INTENT_ID}`;

function snapshot(dir: string): {
  head: string;
  index: string;
  status: string;
} {
  return {
    head: headOf(dir),
    index: gitSync(dir, "ls-files", "-s"),
    status: porcelain(dir),
  };
}

describe("stage commit on a protected branch", () => {
  it.each(
    ["dev", "main"].flatMap((branch) =>
      ["inception", "operations"].map((stage) => ({ branch, stage })),
    ),
  )(
    "remove-stage-branches#AC-5 commit --stage $stage on the protected branch $branch exits 3 naming the topic branch and commits nothing",
    async ({ branch, stage }) => {
      // EN: Arrange: the protected branch holds the intent with its recorded topic branch and a change of the stage.
      // RU: Подготовка: защищенная ветка содержит интент с записанной веткой topic и изменение стадии.
      const env = makeTopicEnv();
      gitSync(env.topicDir, "checkout", "-q", "-B", branch);
      writeFiles(env.topicDir, {
        [`${INTENT_DIR}/${stage}-log.md`]: "# Log\n",
      });
      const before = snapshot(env.topicDir);
      const branchHead = gitSync(env.repo, "rev-parse", `refs/heads/${branch}`);
      // EN: Act.
      // RU: Действие.
      const run = await runGitCli(
        env.topicDir,
        [
          "commit",
          "--intent",
          INTENT_ID,
          "--stage",
          stage,
          "--summary",
          `Stage ${stage} recorded.`,
          "--json",
        ],
        {},
        env.deps,
      );
      // EN: Assert: exit 3 naming the topic branch; no commit on either branch, index and work tree unchanged.
      // RU: Проверка: код 3 с именем ветки topic; ни одного коммита ни в одной ветке, индекс и рабочее дерево не изменены.
      expect(run.code, run.err).toBe(3);
      expect(run.err).toContain(TOPIC_X);
      expect(snapshot(env.topicDir)).toEqual(before);
      expect(gitSync(env.repo, "rev-parse", `refs/heads/${branch}`)).toBe(
        branchHead,
      );
      expect(gitSync(env.repo, "rev-parse", `refs/heads/${TOPIC_X}`)).toBe(
        env.tip,
      );
    },
  );
});
