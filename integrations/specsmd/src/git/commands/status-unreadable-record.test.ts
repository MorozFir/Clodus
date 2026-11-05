// EN: Tests of story git-integration-robustness (AC-3) for finding f-65d4bb85df9a: when the `requirements.md` of the
// EN: intent cannot be parsed in any source (the current tree and the tip of the topic branch), the refusal of
// EN: `aidlc-git status --intent` (exit 3) still asks to convert the git block and also names the file and the parse
// EN: error, so the real cause is visible. Temporary repositories with a bare remote; the command runs in process.
// RU: Тесты истории git-integration-robustness (AC-3) для замечания f-65d4bb85df9a: когда `requirements.md` интента
// RU: нельзя разобрать ни в одном источнике (текущее дерево и вершина ветки topic), отказ `aidlc-git status --intent`
// RU: (код 3) по-прежнему требует преобразовать блок git и также называет файл и ошибку разбора, чтобы была видна
// RU: настоящая причина. Временные репозитории с bare-remote; команда выполняется в процессе.
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, writeFiles } from "../../shared/test-helpers.js";
import {
  INTENT_ID,
  REQUIREMENTS_PATH,
  STATE_V2,
  TOPIC_X,
  commitAll,
  makeTopicEnv,
  runGitCli,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const INSTRUCTION = `convert its git block to schema ${STATE_V2}`;

// EN: Frontmatter of the intent record without the closing `---`.
// RU: Frontmatter записи интента без закрывающего `---`.
function unterminatedRecord(topicWorktree: string): string {
  return [
    "---",
    `intent: ${INTENT_ID}`,
    "git:",
    `  schema: ${STATE_V2}`,
    `  topic_branch: ${TOPIC_X}`,
    "  target_branch: dev",
    `  topic_worktree: ${JSON.stringify(topicWorktree)}`,
    "",
    "# Requirements",
    "",
  ].join("\n");
}

describe("status and an intent record that cannot be parsed", () => {
  it("git-integration-robustness#AC-3 f-65d4bb85df9a an unparsable requirements.md in every source refuses status with exit 3, the instruction to convert, the file and the parse error", async () => {
    const env = makeTopicEnv();
    writeFiles(env.repo, {
      [REQUIREMENTS_PATH]: unterminatedRecord(env.repo),
    });
    commitAll(env.repo, "docs(memory-bank): break the intent record");
    const run = await runGitCli(
      env.repo,
      ["status", "--intent", INTENT_ID],
      {},
      env.deps,
    );
    expect(run.code, run.err).toBe(3);
    expect(run.err).toContain(INSTRUCTION);
    expect(run.err).toContain(REQUIREMENTS_PATH);
    expect(run.err).toContain(
      "frontmatter is not terminated by a closing ---",
    );
  });
});
