// EN: The published loop-state schema agrees with the hand-written validators (design 9.3).
// RU: Опубликованная схема loop-state согласуется с рукописными валидаторами (дизайн 9.3).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PACKAGE_ROOT } from "../../shared/test-helpers.js";
import { checkSchema } from "../tests/test-helpers.js";
import {
  addConflict,
  emptyConflicts,
  resolveConflict,
  validateConflicts,
} from "./conflicts.js";
import { validateLoopState } from "./state.js";
import { makeState, NOW } from "./test-helpers.js";

const schema = JSON.parse(
  readFileSync(
    join(PACKAGE_ROOT, "src", "schema", "loop-state.schema.json"),
    "utf8",
  ),
) as Record<string, unknown>;

function stateSchema(): Record<string, unknown> {
  return schema;
}

function conflictsSchema(): Record<string, unknown> {
  const defs = schema["$defs"] as Record<string, Record<string, unknown>>;
  return { ...(defs["conflicts-file"] ?? {}), $defs: defs };
}

const full = makeState({
  phase: "awaiting-human",
  round: 2,
  checkpoints: { plan: { approved_by: "hana", at: NOW } },
  escalation: {
    kind: "decision",
    reasons: ["budget"],
    summary: "s",
    at: NOW,
    resume_phase: "deciding",
    counter: "red-0",
  },
  pending_outputs: {
    a1: {
      role: "refuter",
      round: 2,
      output: "x.json",
      finding: "f-3b9c0d1e2a4f",
      lens: "independent",
      hook_blocks: 1,
      status: "pending",
    },
  },
  round_stats: [
    {
      round: 1,
      load_bearing: 2,
      repro_required: 0,
      decision: "fix",
      reasons: ["open-load-bearing"],
    },
  ],
  last_green: {
    round: 1,
    attempt: 1,
    ok: true,
    exit_code: 0,
    path: "g.json",
    reviewed_tree: "c".repeat(40),
    created: NOW,
  },
});

describe("loop-state.schema.json", () => {
  it("is a JSON Schema for aidlc-loop-state/v1", () => {
    expect(schema["$schema"]).toContain("json-schema.org");
    expect(JSON.stringify(schema)).toContain("aidlc-loop-state/v1");
  });

  it("accepts a state that the validator accepts", () => {
    expect(validateLoopState(full)).toEqual([]);
    expect(checkSchema(stateSchema(), full)).toEqual([]);
    expect(checkSchema(stateSchema(), makeState())).toEqual([]);
  });

  it.each([
    ["schema", { ...full, schema: "other" }],
    ["phase", { ...full, phase: "sleeping" }],
    ["round", { ...full, round: -1 }],
    ["lock_pending", { ...full, lock_pending: "yes" }],
    ["unknown key", { ...full, extra: 1 }],
    [
      "pending role",
      {
        ...full,
        pending_outputs: {
          a: { ...full.pending_outputs["a1"], role: "Not A Role" },
        },
      },
    ],
    [
      "escalation kind",
      { ...full, escalation: { ...full.escalation, kind: "other" } },
    ],
  ])("both reject a state with a wrong %s", (_name, value) => {
    expect(validateLoopState(value).length).toBeGreaterThan(0);
    expect(checkSchema(stateSchema(), value).length).toBeGreaterThan(0);
  });

  it("describes the conflicts file", () => {
    const opened = addConflict(emptyConflicts("demo-bolt"), {
      test: "a.test.ts::t",
      ref: "s#AC-1",
      reason: "r",
      now: NOW,
    });
    const resolved = resolveConflict(opened.file, {
      id: opened.record.id,
      as: "test-wrong",
      approvedBy: "hana",
      now: NOW,
    }).file;
    for (const file of [emptyConflicts("demo-bolt"), opened.file, resolved]) {
      expect(validateConflicts(file)).toEqual([]);
      expect(checkSchema(conflictsSchema(), file)).toEqual([]);
    }
    const broken = {
      ...opened.file,
      conflicts: [{ ...opened.record, status: "maybe" }],
    };
    expect(validateConflicts(broken).length).toBeGreaterThan(0);
    expect(checkSchema(conflictsSchema(), broken).length).toBeGreaterThan(0);
  });
});
