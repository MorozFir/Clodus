// EN: Repro test of the review finding f-c0f5c3a549bf: the git events writer must not follow a symlinked log path.
// RU: Тест-воспроизведение замечания ревью f-c0f5c3a549bf: запись событий git не должна следовать по символической
// RU: ссылке пути журнала.
import { lstatSync, mkdirSync, readFileSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  makeTempDir,
  writeFiles,
} from "../../shared/test-helpers.js";
import { appendGitEvent, type GitEvent } from "./git-events.js";

afterEach(cleanupTempDirs);

const EVENT: GitEvent = {
  timestamp: "2026-10-10T12:00:00Z",
  event: "branch-created",
  branch: "feature/demo",
  worktree: "/w/demo",
  commit: "abc123",
};

// EN: Result of the call as a value: "resolved" or the error that was thrown.
// RU: Результат вызова как значение: "resolved" или выброшенная ошибка.
async function outcomeOf(log: string): Promise<unknown> {
  return appendGitEvent(log, EVENT).then(
    () => "resolved",
    (error: unknown) => error,
  );
}

function exitCodeOf(outcome: unknown): unknown {
  return (outcome as { exitCode?: unknown }).exitCode;
}

function linkedLog(target: (dir: string) => string): {
  dir: string;
  log: string;
} {
  const dir = makeTempDir("aidlc-events-");
  writeFiles(dir, { secret: "TOKEN=abc\n" });
  mkdirSync(join(dir, "wt"));
  const log = join(dir, "wt", "construction-log.md");
  symlinkSync(target(dir), log);
  return { dir, log };
}

describe("appendGitEvent with a symlinked log path", () => {
  it("f-c0f5c3a549bf a relative link to a file outside the directory is refused with exit 3 and nothing changes", async () => {
    const { dir, log } = linkedLog(() => "../secret");
    const outcome = await outcomeOf(log);
    expect(outcome).not.toBe("resolved");
    expect(exitCodeOf(outcome)).toBe(3);
    expect(readFileSync(join(dir, "secret"), "utf8")).toBe("TOKEN=abc\n");
    expect(lstatSync(log).isSymbolicLink()).toBe(true);
  });

  it("f-c0f5c3a549bf an absolute link to a file outside the directory is refused with exit 3 and nothing changes", async () => {
    const { dir, log } = linkedLog((base) => join(base, "secret"));
    const outcome = await outcomeOf(log);
    expect(outcome).not.toBe("resolved");
    expect(exitCodeOf(outcome)).toBe(3);
    expect(readFileSync(join(dir, "secret"), "utf8")).toBe("TOKEN=abc\n");
    expect(lstatSync(log).isSymbolicLink()).toBe(true);
  });

  it("f-c0f5c3a549bf a dangling link is refused with exit 3 and no file is created at its target", async () => {
    const { dir, log } = linkedLog(() => "../absent");
    const outcome = await outcomeOf(log);
    expect(outcome).not.toBe("resolved");
    expect(exitCodeOf(outcome)).toBe(3);
    expect(lstatSync(log).isSymbolicLink()).toBe(true);
    expect(() => lstatSync(join(dir, "absent"))).toThrow();
  });
});
