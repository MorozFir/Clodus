// EN: Tests of story git-integration-robustness (AC-3) for finding f-387cef3bfbf2: a regular file in
// EN: `memory-bank/bolts` whose name looks like a bolt id is no bolt record, so the session check of `bolt start` does
// EN: not fail on it with ENOTDIR; the session bolt starts (exit 0) and its block names the topic branch. Temporary
// EN: repositories with a bare remote; the command runs in process.
// RU: Тесты истории git-integration-robustness (AC-3) для замечания f-387cef3bfbf2: обычный файл в
// RU: `memory-bank/bolts`, имя которого похоже на id болта, не является записью болта, поэтому проверка сессии
// RU: `bolt start` не завершается на нем с ENOTDIR; болт сессии запускается (код 0), а его блок называет ветку topic.
// RU: Временные репозитории с bare-remote; команда выполняется в процессе.
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, writeFiles } from "../../shared/test-helpers.js";
import {
  PLANNED_BOLT,
  TOPIC_X,
  boltFileOf,
  commitAll,
  gitBlockOf,
  makeTopicEnv,
  runGitCli,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

// EN: Starts the planned bolt as a session bolt next to a regular file `memory-bank/bolts/<name>` and expects success.
// RU: Запускает запланированный болт как болт сессии рядом с обычным файлом `memory-bank/bolts/<name>` и ожидает успех.
async function expectSessionStartNextToFile(name: string): Promise<void> {
  const env = makeTopicEnv();
  writeFiles(env.repo, {
    [`memory-bank/bolts/${name}`]: "a plain file, not a bolt directory\n",
  });
  commitAll(env.repo, "docs(memory-bank): record a plain file among the bolts");
  const run = await runGitCli(
    env.repo,
    ["bolt", "start", PLANNED_BOLT],
    {},
    env.deps,
  );
  expect(run.code, run.err).toBe(0);
  expect(run.err).not.toContain("ENOTDIR");
  expect(gitBlockOf(join(env.repo, boltFileOf(PLANNED_BOLT)))).toEqual(
    expect.objectContaining({ branch: TOPIC_X }),
  );
}

describe("session bolt start and a file named like a bolt id", () => {
  it("git-integration-robustness#AC-3 f-387cef3bfbf2 a regular file core-file-1a2b3c4d with the hash of the intent in memory-bank/bolts does not stop a session bolt start", async () => {
    await expectSessionStartNextToFile("core-file-1a2b3c4d");
  });

  it("git-integration-robustness#AC-3 f-387cef3bfbf2 a regular file core-file without a hash in memory-bank/bolts does not stop a session bolt start", async () => {
    await expectSessionStartNextToFile("core-file");
  });
});
