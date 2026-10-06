// EN: Tests of the bolt artifact layout (loop-state-and-phases, safety of ids).
// RU: Тесты расположения артефактов болта (loop-state-and-phases, безопасность идентификаторов).
import { describe, expect, it } from "vitest";
import {
  assertBoltId,
  boltPaths,
  roleReportPath,
  roundDir,
  toRepoPath,
} from "./paths.js";

describe("assertBoltId", () => {
  it.each(["demo-bolt", "a", "indexer-core-chunking", "x1-y2"])(
    "accepts %s",
    (id) => {
      expect(() => {
        assertBoltId(id);
      }).not.toThrow();
    },
  );

  it.each(["", "../x", "a/b", "A-b", "a_b", "-a", "a-", "a--b", "a b", ".."])(
    "rejects %j with a usage error",
    (id) => {
      expect(() => {
        assertBoltId(id);
      }).toThrowError(expect.objectContaining({ exitCode: 2 }) as Error);
    },
  );
});

describe("boltPaths", () => {
  const paths = boltPaths("/repo", "demo-bolt");

  it("places every artifact below memory-bank/bolts/<id>", () => {
    expect(paths.boltDir).toBe("/repo/memory-bank/bolts/demo-bolt");
    expect(paths.boltFile).toBe("/repo/memory-bank/bolts/demo-bolt/bolt.md");
    expect(paths.verificationDir).toBe(
      "/repo/memory-bank/bolts/demo-bolt/verification",
    );
    expect(paths.statePath).toBe(
      "/repo/memory-bank/bolts/demo-bolt/verification/state.json",
    );
    expect(paths.ledgerPath).toBe(
      "/repo/memory-bank/bolts/demo-bolt/verification/findings.json",
    );
    expect(paths.lockPath).toBe(
      "/repo/memory-bank/bolts/demo-bolt/verification/test-lock.json",
    );
    expect(paths.conflictsPath).toBe(
      "/repo/memory-bank/bolts/demo-bolt/verification/conflicts.json",
    );
    expect(paths.gatesDir).toBe(
      "/repo/memory-bank/bolts/demo-bolt/verification/gates",
    );
    expect(paths.testPlanPath).toBe(
      "/repo/memory-bank/bolts/demo-bolt/vc-02-test-plan.md",
    );
    expect(paths.reviewFindingsPath).toBe(
      "/repo/memory-bank/bolts/demo-bolt/review-findings.md",
    );
  });

  it("derives round directories and role report paths", () => {
    expect(roundDir(paths, 2)).toBe(
      "/repo/memory-bank/bolts/demo-bolt/verification/round-2",
    );
    expect(roleReportPath(paths, 2, "edge-case")).toBe(
      "/repo/memory-bank/bolts/demo-bolt/verification/round-2/edge-case.json",
    );
  });

  it("refuses an unsafe id", () => {
    expect(() => boltPaths("/repo", "../etc")).toThrowError(
      expect.objectContaining({ exitCode: 2 }) as Error,
    );
  });
});

describe("toRepoPath", () => {
  it("returns a POSIX path relative to the root", () => {
    expect(toRepoPath("/repo", "/repo/memory-bank/x/y.json")).toBe(
      "memory-bank/x/y.json",
    );
  });
});
