import fc from "fast-check";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { RISK_FLAGS, rubricLevel } from "../complexity/rubric.js";
import {
  assignmentFile,
  boltData,
  boltFile,
  cleanupTempDirs,
  makeRoot,
  outsideModels,
  runIn,
  writeIn,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const BLOCK_KEYS = [
  "level",
  "source",
  "score",
  "risk",
  "rationale",
  "override_reason",
];

const modelsOf = (root: string, id: string): Record<string, unknown> =>
  boltData(root, id)["models"] as Record<string, unknown>;

const withoutModels = (
  data: Record<string, unknown>,
): Record<string, unknown> =>
  Object.fromEntries(Object.entries(data).filter(([key]) => key !== "models"));

const textOf = (root: string, id: string): string =>
  readFileSync(boltFile(root, id), "utf8");

describe("complexity command", () => {
  it("complexity writes the rubric block and keeps the rest of bolt.md", async () => {
    const root = makeRoot();
    const before = textOf(root, "rubric-bolt");
    const dataBefore = boltData(root, "rubric-bolt");
    const run = await runIn(root, ["complexity", "--bolt", "rubric-bolt"]);
    expect(run.code).toBe(0);
    const after = textOf(root, "rubric-bolt");
    const models = modelsOf(root, "rubric-bolt");
    const block = models["complexity"] as Record<string, unknown>;
    expect(Object.keys(block)).toEqual(BLOCK_KEYS);
    expect(block).toEqual({
      level: "medium",
      source: "rubric",
      score: 7,
      risk: [],
      rationale: "score 7 (2+1+2+2) -> medium",
      override_reason: null,
    });
    expect(models["pin"]).toBeNull();
    expect(withoutModels(boltData(root, "rubric-bolt"))).toEqual(
      withoutModels(dataBefore),
    );
    expect(outsideModels(after)).toEqual(outsideModels(before));
    expect(after).not.toBe(before);

    const risky = await runIn(root, [
      "complexity",
      "--bolt",
      "rubric-bolt",
      "--risk",
      "public-interface",
    ]);
    expect(risky.code).toBe(0);
    expect(modelsOf(root, "rubric-bolt")["complexity"]).toEqual({
      level: "high",
      source: "rubric",
      score: 7,
      risk: ["public-interface"],
      rationale: "score 7 (2+1+2+2), risk public-interface -> medium+1",
      override_reason: null,
    });
    expect(outsideModels(textOf(root, "rubric-bolt"))).toEqual(
      outsideModels(before),
    );

    const stored = await runIn(root, ["complexity", "--bolt", "rubric-bolt"]);
    expect(stored.code).toBe(0);
    const kept = modelsOf(root, "rubric-bolt")["complexity"] as Record<
      string,
      unknown
    >;
    expect(kept["risk"]).toEqual(["public-interface"]);
    expect(kept["level"]).toBe("high");

    const cleared = await runIn(root, [
      "complexity",
      "--bolt",
      "rubric-bolt",
      "--risk",
      "",
    ]);
    expect(cleared.code).toBe(0);
    const empty = modelsOf(root, "rubric-bolt")["complexity"] as Record<
      string,
      unknown
    >;
    expect(empty["risk"]).toEqual([]);
    expect(empty["level"]).toBe("medium");
  });

  it("level equals the rubric for any scores and risk flags (property)", async () => {
    const root = makeRoot();
    const text = (scores: number[], extra: string): string =>
      [
        "---",
        "id: gen-bolt",
        "type: tdd-verified-construction-bolt",
        "status: planned",
        "# EN: Comment.",
        "# RU: Комментарий.",
        "complexity:",
        `  avg_complexity: ${String(scores[0])}`,
        `  avg_uncertainty: ${String(scores[1])}`,
        `  max_dependencies: ${String(scores[2])}`,
        `  testing_scope: ${String(scores[3])}`,
        extra,
        "---",
        "",
        "Body.",
        "",
      ].join("\n");
    writeIn(
      root,
      "memory-bank/bolts/gen-bolt/bolt.md",
      text([3, 3, 3, 3], "models:\n  pin: null"),
    );
    const example = await runIn(root, [
      "complexity",
      "--bolt",
      "gen-bolt",
      "--risk",
      "",
    ]);
    expect(example.code).toBe(0);
    expect(
      (modelsOf(root, "gen-bolt")["complexity"] as Record<string, unknown>)[
        "level"
      ],
    ).toBe("high");
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.integer({ min: 1, max: 3 }), {
          minLength: 4,
          maxLength: 4,
        }),
        fc.subarray([...RISK_FLAGS]),
        async (scores, flags) => {
          const input = text(scores, "models:\n  pin: null");
          writeIn(root, "memory-bank/bolts/gen-bolt/bolt.md", input);
          const run = await runIn(root, [
            "complexity",
            "--bolt",
            "gen-bolt",
            "--risk",
            flags.join(","),
          ]);
          expect(run.code).toBe(0);
          const score = scores.reduce((sum, value) => sum + value, 0);
          const block = modelsOf(root, "gen-bolt")["complexity"] as Record<
            string,
            unknown
          >;
          expect(block["level"]).toBe(rubricLevel(score, flags.length));
          expect(block["score"]).toBe(score);
          expect(outsideModels(textOf(root, "gen-bolt"))).toEqual(
            outsideModels(input),
          );
        },
      ),
      { numRuns: 25 },
    );
  });

  it("set with reason stores an override", async () => {
    const root = makeRoot();
    const before = textOf(root, "rubric-bolt");
    const reason = 'needs "care": a # not a comment';
    const run = await runIn(root, [
      "complexity",
      "--bolt",
      "rubric-bolt",
      "--set",
      "low",
      "--reason",
      reason,
    ]);
    expect(run.code).toBe(0);
    const block = modelsOf(root, "rubric-bolt")["complexity"] as Record<
      string,
      unknown
    >;
    expect(Object.keys(block)).toEqual(BLOCK_KEYS);
    expect(block).toEqual({
      level: "low",
      source: "override",
      score: 7,
      risk: [],
      rationale: "score 7 (2+1+2+2) -> medium",
      override_reason: reason,
    });
    expect(outsideModels(textOf(root, "rubric-bolt"))).toEqual(
      outsideModels(before),
    );
  });

  it("set without reason exits 5", async () => {
    const root = makeRoot();
    const before = textOf(root, "rubric-bolt");
    const attempts: string[][] = [
      ["--set", "high"],
      ["--set", "high", "--reason", ""],
      ["--reason", "no level given"],
      ["--set", "extreme", "--reason", "outside the scale"],
    ];
    for (const extra of attempts) {
      const run = await runIn(root, [
        "complexity",
        "--bolt",
        "rubric-bolt",
        ...extra,
      ]);
      expect(run.code, extra.join(" ")).toBe(5);
      expect(run.stderr, extra.join(" ")).not.toBe("");
      expect(textOf(root, "rubric-bolt"), extra.join(" ")).toBe(before);
    }
  });

  it("frozen bolt exits 5 and keeps bolt.md", async () => {
    const root = makeRoot();
    writeIn(
      root,
      "memory-bank/bolts/frozen-bolt/models/assignment.json",
      "{}\n",
    );
    expect(readFileSync(assignmentFile(root, "frozen-bolt"), "utf8")).toBe(
      "{}\n",
    );
    const before = textOf(root, "frozen-bolt");
    const plain = await runIn(root, ["complexity", "--bolt", "frozen-bolt"]);
    expect(plain.code).toBe(5);
    expect(plain.stderr).not.toBe("");
    expect(textOf(root, "frozen-bolt")).toBe(before);
    const forced = await runIn(root, [
      "complexity",
      "--bolt",
      "frozen-bolt",
      "--set",
      "high",
      "--reason",
      "late change",
    ]);
    expect(forced.code).toBe(5);
    expect(textOf(root, "frozen-bolt")).toBe(before);
  });

  it("bolt without complexity block is defaulted", async () => {
    const root = makeRoot();
    const run = await runIn(root, ["complexity", "--bolt", "no-block-bolt"]);
    expect(run.code).toBe(0);
    const models = modelsOf(root, "no-block-bolt");
    expect(models["complexity"]).toEqual({
      level: "medium",
      source: "defaulted",
      score: null,
      risk: [],
      rationale: "no complexity block -> medium (defaulted)",
      override_reason: null,
    });
    expect(models["pin"]).toBeNull();

    const bare = await runIn(root, ["complexity", "--bolt", "legacy-planned"]);
    expect(bare.code).toBe(0);
    const created = modelsOf(root, "legacy-planned");
    expect(created["pin"]).toBeNull();
    const block = created["complexity"] as Record<string, unknown>;
    expect(block["level"]).toBe("medium");
    expect(block["source"]).toBe("defaulted");
    expect(boltData(root, "legacy-planned")["executor"]).toBe("model-c");
  });

  it("missing bolt and invalid id exit 5", async () => {
    const root = makeRoot();
    const missing = await runIn(root, ["complexity", "--bolt", "no-such-bolt"]);
    expect(missing.code).toBe(5);
    expect(missing.stderr).toContain("no-such-bolt");
    const invalid = await runIn(root, ["complexity", "--bolt", "../alpha"]);
    expect(invalid.code).toBe(5);
  });
});
