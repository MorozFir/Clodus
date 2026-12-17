// EN: Test of story remove-stage-branches (AC-6): an intent from `intent start` to `intent finish` with a session bolt
// EN: creates no branch besides `main`, `dev` and the topic branch and records no stage keys. The exit code of
// EN: `intent finish` is not asserted: recognising the integrated session bolt belongs to integration-state-from-git.
// RU: Тест истории remove-stage-branches (AC-6): интент от `intent start` до `intent finish` с болтом сессии не создает
// RU: веток, кроме `main`, `dev` и ветки topic, и не записывает ключей стадий. Код завершения `intent finish` не
// RU: проверяется: распознавание интегрированного болта сессии относится к integration-state-from-git.
import { readFileSync, realpathSync, writeFileSync } from "node:fs";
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
  boltFileOf,
  gitBlockOf,
  localBranches,
  makeRepoWithRemote,
  plannedBoltMd,
  runGitCli,
  unitBriefMd,
  type CliRun,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

const INTENT_DIR = `memory-bank/intents/${INTENT_ID}`;

describe("an intent without stage branches", () => {
  it("remove-stage-branches#AC-6 intent start, inception commit, session bolt, operations commit and intent finish leave only main, dev and the topic branch and no stage keys", async () => {
    const made = makeRepoWithRemote({
      "memory-bank/git.yaml": "schema: aidlc-git/v1\nworktree_provider: git\n",
    });
    const repo = realpathSync(made.repo);
    gitSync(repo, "config", "user.name", "Test");
    gitSync(repo, "config", "user.email", "test@example.invalid");
    gitSync(repo, "checkout", "-q", "-b", "dev", "origin/dev");
    const aidlc = (argv: readonly string[]): Promise<CliRun> =>
      runGitCli(repo, argv);
    const must = async (argv: readonly string[]): Promise<void> => {
      const run = await aidlc(argv);
      expect(run.code, `${argv.join(" ")}: ${run.err}`).toBe(0);
    };

    await must([
      "intent",
      "start",
      "--intent",
      INTENT_ID,
      "--type",
      "feature",
      "--name",
      "y",
    ]);
    writeFiles(repo, {
      [`${INTENT_DIR}/stories/s1.md`]: "# Story 1\n",
      [`${INTENT_DIR}/units/core/unit-brief.md`]: unitBriefMd(
        "core",
        "complete",
      ),
      [boltFileOf(PLANNED_BOLT)]: plannedBoltMd(PLANNED_BOLT),
    });
    await must([
      "commit",
      "--intent",
      INTENT_ID,
      "--stage",
      "inception",
      "--summary",
      "Stories added.",
    ]);
    await must(["bolt", "start", PLANNED_BOLT]);
    writeFiles(repo, {
      "src/a.ts": "export const a = 1;\n",
      [`${INTENT_DIR}/units/core/construction-log.md`]: "# Construction Log\n",
    });
    await must([
      "commit",
      "--intent",
      INTENT_ID,
      "--bolt",
      PLANNED_BOLT,
      "--stage",
      "implement",
      "--summary",
      "Implemented the core.",
    ]);
    const boltFile = join(repo, boltFileOf(PLANNED_BOLT));
    writeFileSync(
      boltFile,
      readFileSync(boltFile, "utf8").replace(
        /^status: .*$/m,
        "status: complete",
      ),
    );
    await must([
      "commit",
      "--intent",
      INTENT_ID,
      "--bolt",
      PLANNED_BOLT,
      "--stage",
      "complete",
      "--summary",
      "All stories pass.",
    ]);
    writeFiles(repo, { [`${INTENT_DIR}/operations-log.md`]: "# Operations\n" });
    await must([
      "commit",
      "--intent",
      INTENT_ID,
      "--stage",
      "operations",
      "--summary",
      "Operations recorded.",
    ]);
    await aidlc(["intent", "finish", INTENT_ID, "--no-fetch"]);

    expect(localBranches(repo)).toEqual(["dev", "feature/y", "main"]);
    for (const file of [
      `${INTENT_DIR}/requirements.md`,
      boltFileOf(PLANNED_BOLT),
    ]) {
      const keys = Object.keys(gitBlockOf(join(repo, file)));
      expect(keys.length, file).toBeGreaterThan(0);
      expect(
        keys.filter(
          (key) =>
            key.startsWith("inception_") || key.startsWith("operations_"),
        ),
        file,
      ).toEqual([]);
    }
  });
});
