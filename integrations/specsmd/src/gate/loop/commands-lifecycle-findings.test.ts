// EN: Repro test of the review finding f-b2472ff5dc8f (gate-init-base-commit EC-1): a detached HEAD is refused whenever
// EN: git.base_commit is used, with or without git.branch.
// RU: Тест-воспроизведение замечания ревью f-b2472ff5dc8f (gate-init-base-commit EC-1): detached HEAD отклоняется
// RU: всегда, когда используется git.base_commit, с git.branch или без него.
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  SELECTION_BLOCK,
} from "../../shared/test-helpers.js";
import { BOLT, Project } from "./test-helpers.js";

afterEach(cleanupTempDirs);

function boltWithBase(base: string): string {
  return [
    "---",
    `id: ${BOLT}`,
    "status: in-progress",
    "type: tdd-verified-construction-bolt",
    "git:",
    `  base_commit: ${base}`,
    SELECTION_BLOCK.trimEnd(),
    "---",
    "",
    "# Bolt",
    "",
  ].join("\n");
}

describe("init with git.base_commit and a detached HEAD", () => {
  it("f-b2472ff5dc8f a detached HEAD is refused with exit 3 when only git.base_commit is recorded", async () => {
    const project = new Project();
    const first = project.git("rev-parse", "HEAD");
    project.write({
      [`memory-bank/bolts/${BOLT}/bolt.md`]: boltWithBase(first),
    });
    project.commitAll("record the base commit only");
    project.git("checkout", "-q", "--detach");
    const result = await project.run("init", "--bolt", BOLT);
    expect(result.code, result.stderr).toBe(3);
    expect(result.stderr).toMatch(/detached/i);
    expect(
      project.exists(`memory-bank/bolts/${BOLT}/verification/state.json`),
    ).toBe(false);
  });
});
