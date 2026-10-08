// EN: Tests of the conflict records (spec-test-conflict-channel).
// RU: Тесты записей конфликтов (spec-test-conflict-channel).
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanupTempDirs, makeTempDir } from "../../shared/test-helpers.js";
import {
  addConflict,
  consumeAmendments,
  emptyConflicts,
  openConflicts,
  pendingAmendment,
  readConflicts,
  resolveConflict,
  validateConflicts,
  writeConflicts,
} from "./conflicts.js";
import { StateInvalidError } from "./state.js";

afterEach(cleanupTempDirs);

const NOW = "2026-10-05T14:00:00Z";
const T = "src/x.test.ts::splits by heading";

function opened() {
  return addConflict(emptyConflicts("demo-bolt"), {
    test: T,
    ref: "s#AC-1",
    reason: "the test expects 2 but the story says 1",
    now: NOW,
  });
}

describe("addConflict", () => {
  it("creates an open record with a c-<hash> id", () => {
    const { file, record } = opened();
    expect(record.id).toMatch(/^c-[0-9a-f]{12}$/);
    expect(record).toMatchObject({
      test: T,
      ref: "s#AC-1",
      status: "open",
      created: NOW,
      resolution: null,
    });
    expect(openConflicts(file)).toEqual([record]);
    expect(validateConflicts(file)).toEqual([]);
  });

  it("gives different ids to different conflicts and is deterministic", () => {
    const first = opened();
    const again = opened();
    expect(again.record.id).toBe(first.record.id);
    const second = addConflict(first.file, {
      test: "src/x.test.ts::joins parts",
      ref: "s#AC-2",
      reason: "r",
      now: NOW,
    });
    expect(second.record.id).not.toBe(first.record.id);
  });

  it("rejects a second open conflict for the same test with a usage error", () => {
    const { file } = opened();
    expect(() =>
      addConflict(file, { test: T, ref: "s#AC-1", reason: "again", now: NOW }),
    ).toThrowError(expect.objectContaining({ exitCode: 2 }) as Error);
  });

  it("rejects an empty reason or reference", () => {
    expect(() =>
      addConflict(emptyConflicts("b"), {
        test: T,
        ref: "",
        reason: "r",
        now: NOW,
      }),
    ).toThrowError(expect.objectContaining({ exitCode: 2 }) as Error);
    expect(() =>
      addConflict(emptyConflicts("b"), {
        test: T,
        ref: "s#AC-1",
        reason: "  ",
        now: NOW,
      }),
    ).toThrowError(expect.objectContaining({ exitCode: 2 }) as Error);
  });
});

describe("resolveConflict", () => {
  it("test-wrong records an amendment right for the file of the test", () => {
    const { file, record } = opened();
    const resolved = resolveConflict(file, {
      id: record.id,
      as: "test-wrong",
      approvedBy: "hana",
      now: "2026-10-05T15:00:00Z",
    });
    expect(resolved.record).toMatchObject({
      status: "resolved",
      resolution: {
        as: "test-wrong",
        approved_by: "hana",
        at: "2026-10-05T15:00:00Z",
        files: ["src/x.test.ts"],
        amendment_consumed: false,
      },
    });
    expect(openConflicts(resolved.file)).toEqual([]);
    expect(pendingAmendment(resolved.file)).toEqual({
      conflict: record.id,
      approved_by: "hana",
      files: ["src/x.test.ts"],
    });
    expect(pendingAmendment(consumeAmendments(resolved.file))).toBeNull();
  });

  it("the other resolutions grant no amendment", () => {
    for (const as of ["spec-wrong", "implementation-wrong"] as const) {
      const { file, record } = opened();
      const resolved = resolveConflict(file, {
        id: record.id,
        as,
        approvedBy: "hana",
        now: NOW,
      });
      expect(resolved.record.resolution?.files).toEqual([]);
      expect(pendingAmendment(resolved.file)).toBeNull();
    }
  });

  it("rejects an unknown id, a resolved conflict and an empty approver", () => {
    const { file, record } = opened();
    const args = { as: "test-wrong" as const, approvedBy: "hana", now: NOW };
    expect(() =>
      resolveConflict(file, { ...args, id: "c-000000000000" }),
    ).toThrowError(expect.objectContaining({ exitCode: 2 }) as Error);
    expect(() =>
      resolveConflict(file, { ...args, id: record.id, approvedBy: " " }),
    ).toThrowError(expect.objectContaining({ exitCode: 2 }) as Error);
    const done = resolveConflict(file, { ...args, id: record.id }).file;
    expect(() =>
      resolveConflict(done, { ...args, id: record.id }),
    ).toThrowError(expect.objectContaining({ exitCode: 2 }) as Error);
  });

  it("does not mutate its input", () => {
    const { file, record } = opened();
    const copy = structuredClone(file);
    resolveConflict(file, {
      id: record.id,
      as: "test-wrong",
      approvedBy: "h",
      now: NOW,
    });
    expect(file).toEqual(copy);
  });
});

describe("persistence", () => {
  it("reads a missing file as an empty record set", async () => {
    const dir = makeTempDir();
    expect(
      await readConflicts(join(dir, "conflicts.json"), "demo-bolt"),
    ).toEqual(emptyConflicts("demo-bolt"));
  });

  it("round-trips and rejects an invalid or foreign file", async () => {
    const dir = makeTempDir();
    const path = join(dir, "v", "conflicts.json");
    const { file } = opened();
    await writeConflicts(path, file);
    expect(await readConflicts(path, "demo-bolt")).toEqual(file);
    await expect(readConflicts(path, "other-bolt")).rejects.toBeInstanceOf(
      StateInvalidError,
    );
    writeFileSync(path, '{"schema":"x"}');
    await expect(readConflicts(path, "demo-bolt")).rejects.toBeInstanceOf(
      StateInvalidError,
    );
    writeFileSync(path, "{broken");
    await expect(readConflicts(path, "demo-bolt")).rejects.toMatchObject({
      exitCode: 4,
    });
  });
});
