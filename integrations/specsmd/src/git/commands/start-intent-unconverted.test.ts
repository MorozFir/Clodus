// EN: Regression tests of story git-integration-robustness (AC-4) for finding f-5a0a9008082e: `aidlc-git intent start`
// EN: on an intent whose `requirements.md` holds a v1 block or a block without the schema marker exits 3 with the
// EN: instruction to convert its git block to schema `aidlc-git-state/v2` and writes nothing. Temporary repositories
// EN: with a bare remote; the command runs in process.
// RU: Регрессионные тесты истории git-integration-robustness (AC-4) для замечания f-5a0a9008082e:
// RU: `aidlc-git intent start` для интента, чей `requirements.md` содержит блок v1 или блок без метки схемы,
// RU: завершается с кодом 3 с указанием преобразовать его блок git к схеме `aidlc-git-state/v2` и ничего не пишет.
// RU: Временные репозитории с bare-remote; команда выполняется в процессе.
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  TOPIC_X,
  headsAndWorktrees,
  makeTopicEnv,
  runGitCli,
  workTreeFiles,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const MESSAGE = `intent ${INTENT_ID} has no git block of schema aidlc-git-state/v2; convert its git block to schema aidlc-git-state/v2`;

async function expectRefused(
  block: Record<string, string | null>,
): Promise<void> {
  const env = makeTopicEnv({ intentBlock: block });
  const refs = headsAndWorktrees(env.repo);
  const files = workTreeFiles(env.repo);
  const run = await runGitCli(
    env.repo,
    ["intent", "start", "--intent", INTENT_ID],
    {},
    env.deps,
  );
  expect(run.code, run.err).toBe(3);
  expect(run.err).toContain(MESSAGE);
  expect(headsAndWorktrees(env.repo)).toEqual(refs);
  expect(workTreeFiles(env.repo)).toEqual(files);
}

describe("intent start on an unconverted intent record", () => {
  it("regression git-integration-robustness#AC-4 f-5a0a9008082e intent start on a v1 block with base_branch exits 3 with the instruction to convert and writes nothing", async () => {
    await expectRefused({
      topic_branch: TOPIC_X,
      base_branch: "dev",
      inception_branch: null,
      operations_branch: null,
    });
  });

  it("regression git-integration-robustness#AC-4 f-5a0a9008082e intent start on a block without the schema marker exits 3 with the instruction to convert and writes nothing", async () => {
    await expectRefused({ topic_branch: TOPIC_X, target_branch: "dev" });
  });
});
