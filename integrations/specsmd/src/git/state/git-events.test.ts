// EN: Tests of story record-git-state (AC-3, EC-1): the git events table of the logs.
// RU: Тесты истории record-git-state (AC-3, EC-1): таблица событий git в журналах.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDirs,
  listDir,
  makeTempDir,
} from "../../shared/test-helpers.js";
import { eventRows } from "../test-helpers.js";
import { appendGitEvent, type GitEvent } from "./git-events.js";

afterEach(cleanupTempDirs);

const HEADER = "| Timestamp | Event | Branch | Worktree | Commit |";

const FIRST: GitEvent = {
  timestamp: "2026-10-10T12:00:00Z",
  event: "branch-created",
  branch: "feature/demo",
  worktree: "/w/demo",
  commit: "abc123",
};

const SECOND: GitEvent = {
  timestamp: "2026-10-10T12:05:00Z",
  event: "branch-created",
  branch: "feature/demo--inception--alpha-1a2b3c4d",
  worktree: "/w/demo-inception",
  commit: "abc123",
};

const LOG = `---
intent: alpha-1a2b3c4d
status: in-progress
---

# Inception Log: alpha-1a2b3c4d

## Overview

Some text with a | pipe and no table.
`;

function logWith(text: string, name = "inception-log.md"): string {
  const file = join(makeTempDir("aidlc-log-"), name);
  writeFileSync(file, text);
  return file;
}

describe("appendGitEvent", () => {
  it("record-git-state EC-1 a log without the table gets the table with the row and the existing content stays unchanged", async () => {
    const file = logWith(LOG);
    await appendGitEvent(file, FIRST);
    const after = readFileSync(file, "utf8");
    expect(after.startsWith(LOG)).toBe(true);
    expect(after.split("\n")).toContain(HEADER);
    expect(after).toMatch(/^\|[\s:|-]*-[\s:|-]*\|$/m);
    expect(eventRows(after)).toEqual([FIRST]);
  });

  it("record-git-state EC-1 the separator line follows the header line and the row follows the separator", async () => {
    const file = logWith(LOG);
    await appendGitEvent(file, FIRST);
    const lines = readFileSync(file, "utf8").split("\n");
    const header = lines.indexOf(HEADER);
    expect(header).toBeGreaterThan(-1);
    expect(lines[header + 1]).toMatch(/^\|[ :|-]+\|$/);
    expect(lines[header + 2]).toBe(
      "| 2026-10-10T12:00:00Z | branch-created | feature/demo | /w/demo | abc123 |",
    );
  });

  it("record-git-state AC-3 a second event is appended as the next row of the same table", async () => {
    const file = logWith(LOG);
    await appendGitEvent(file, FIRST);
    const afterFirst = readFileSync(file, "utf8");
    await appendGitEvent(file, SECOND);
    const after = readFileSync(file, "utf8");
    expect(after.split("\n").filter((line) => line === HEADER)).toHaveLength(1);
    expect(eventRows(after)).toEqual([FIRST, SECOND]);
    expect(after.startsWith(afterFirst.trimEnd())).toBe(true);
  });

  it("record-git-state AC-3 a row is added directly after the last row of an existing table and the rest of the log stays unchanged", async () => {
    const existing = `# Construction Log\n\n## Git events\n\n${HEADER}\n|-----------|-------|--------|----------|--------|\n| 2026-10-09T10:00:00Z | branch-created | feature/old | /w/old | 111 |\n\n## Next section\n\nText after the table.\n`;
    const file = logWith(existing, "construction-log.md");
    await appendGitEvent(file, SECOND);
    const after = readFileSync(file, "utf8");
    expect(after).toBe(
      `# Construction Log\n\n## Git events\n\n${HEADER}\n|-----------|-------|--------|----------|--------|\n| 2026-10-09T10:00:00Z | branch-created | feature/old | /w/old | 111 |\n| 2026-10-10T12:05:00Z | branch-created | feature/demo--inception--alpha-1a2b3c4d | /w/demo-inception | abc123 |\n\n## Next section\n\nText after the table.\n`,
    );
  });

  it("record-git-state AC-3 an event for a log file that does not exist yet creates the file with the table", async () => {
    const file = join(makeTempDir("aidlc-log-"), "construction-log.md");
    await appendGitEvent(file, FIRST);
    const after = readFileSync(file, "utf8");
    expect(after.split("\n")).toContain(HEADER);
    expect(eventRows(after)).toEqual([FIRST]);
  });

  it("record-git-state AC-3 the append is atomic: no temporary file is left next to the log", async () => {
    const file = logWith(LOG);
    await appendGitEvent(file, FIRST);
    await appendGitEvent(file, SECOND);
    expect(listDir(dirname(file))).toEqual(["inception-log.md"]);
  });
});
