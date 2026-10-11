// EN: Repro test of the review finding f-c4b360cda1e8: the git events writer must not follow a symlinked directory
// EN: (`intents/<intent>` or `units/<unit>`) on the path of the log.
// RU: Тест-воспроизведение замечания ревью f-c4b360cda1e8: запись событий git не должна следовать по символической
// RU: ссылке на каталог (`intents/<intent>` или `units/<unit>`) в пути журнала.
import { mkdirSync, readdirSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, makeTempDir } from "../../shared/test-helpers.js";
import { appendGitEvent, type GitEvent } from "./git-events.js";

afterEach(cleanupTempDirs);

const EVENT: GitEvent = {
  timestamp: "2026-10-10T12:00:00Z",
  event: "branch-created",
  branch: "feature/demo",
  worktree: "/w/demo",
  commit: "abc123",
};

async function outcomeOf(log: string): Promise<unknown> {
  return appendGitEvent(log, EVENT).then(
    () => "resolved",
    (error: unknown) => error,
  );
}

function exitCodeOf(outcome: unknown): unknown {
  return (outcome as { exitCode?: unknown }).exitCode;
}

describe("appendGitEvent with a symlinked directory on the log path", () => {
  it("f-c4b360cda1e8 an intent directory that is a link to a directory outside is refused with exit 3 and nothing is written there", async () => {
    const dir = makeTempDir("aidlc-events-");
    const outside = join(dir, "outside");
    mkdirSync(outside);
    const intents = join(dir, "wt", "memory-bank", "intents");
    mkdirSync(intents, { recursive: true });
    symlinkSync(outside, join(intents, "alpha-1a2b3c4d"));
    const outcome = await outcomeOf(
      join(intents, "alpha-1a2b3c4d", "inception-log.md"),
    );
    expect(outcome).not.toBe("resolved");
    expect(exitCodeOf(outcome)).toBe(3);
    expect(readdirSync(outside)).toEqual([]);
  });

  it("f-c4b360cda1e8 a unit directory that is a link to a directory outside is refused with exit 3 and nothing is written there", async () => {
    const dir = makeTempDir("aidlc-events-");
    const outside = join(dir, "outside");
    mkdirSync(outside);
    const units = join(
      dir,
      "wt",
      "memory-bank",
      "intents",
      "alpha-1a2b3c4d",
      "units",
    );
    mkdirSync(units, { recursive: true });
    symlinkSync(outside, join(units, "core"));
    const outcome = await outcomeOf(join(units, "core", "construction-log.md"));
    expect(outcome).not.toBe("resolved");
    expect(exitCodeOf(outcome)).toBe(3);
    expect(readdirSync(outside)).toEqual([]);
  });
});
