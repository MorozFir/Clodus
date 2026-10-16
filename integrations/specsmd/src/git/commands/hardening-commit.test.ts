// EN: Tests of the hardening bolt for `aidlc-git commit --stage` (deferred-findings-git-cli EC-19): a stage path that is
// EN: staged as added and deleted again (status `AD`) does not stop the commit of the other stage files.
// RU: Тесты bolt hardening для `aidlc-git commit --stage` (deferred-findings-git-cli EC-19): путь стадии, добавленный в
// RU: индекс и снова удаленный (статус `AD`), не останавливает коммит остальных файлов стадии.
import { rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  gitSync,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  BOLT_ID,
  INTENT_ID,
  headOf,
  makeWorkEnv,
  runGitCli,
} from "../test-helpers.js";

afterEach(cleanupTempDirs);

describe("a stage path staged as added and deleted again", () => {
  it("deferred-findings-git-cli#EC-19 the stage is committed with exit 0 and only the paths that exist are in the commit", async () => {
    const env = makeWorkEnv({ changes: false, block: "uncommitted" });
    const temporary = `memory-bank/bolts/${BOLT_ID}/tmp.md`;
    const notes = `memory-bank/bolts/${BOLT_ID}/notes.md`;
    writeFiles(env.workDir, { [temporary]: "x\n" });
    gitSync(env.workDir, "add", temporary);
    rmSync(join(env.workDir, temporary));
    writeFiles(env.workDir, { [notes]: "y\n" });
    const before = headOf(env.workDir);
    const run = await runGitCli(
      env.workDir,
      [
        "commit",
        "--intent",
        INTENT_ID,
        "--bolt",
        BOLT_ID,
        "--stage",
        "implement",
        "--summary",
        "Notes added.",
      ],
      {},
      env.deps,
    );
    expect(run.code, run.err).toBe(0);
    expect(headOf(env.workDir)).not.toBe(before);
    const committed = gitSync(
      env.workDir,
      "diff-tree",
      "--no-commit-id",
      "--name-only",
      "-r",
      "HEAD",
    ).split("\n");
    expect(committed).toContain(notes);
    expect(committed).not.toContain(temporary);
  });
});
