import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ASSIGNMENT_FILE,
  ASSIGNMENT_SCHEMA,
  boltTypeStages,
  freezeBolt,
  readFrozenAssignment,
} from "./freeze.js";
import type { FreezeOptions } from "./freeze.js";
import { resolveStage, serializeAssignment } from "./resolve.js";
import {
  configError,
  contextWith,
  freezeCatalogue,
  personalWith,
  projectWith,
  resolutionError,
  thrown,
  thrownAsync,
} from "./test-helpers.js";
import type { BoltModels, FrozenAssignment } from "./types.js";

const VERIFY_ROLES = [
  "verify.edge-case-auditor",
  "verify.finding-refuter",
  "verify.functional-verifier",
  "verify.implementer",
  "verify.security-verifier",
  "verify.test-author",
];

// EN: Stage keys of each bolt type written down from design section 3 and the bolt type templates.
// RU: Ключи стадий каждого типа болта, выписанные из раздела 3 дизайна и шаблонов типов болтов.
const EXPECTED: Record<string, string[]> = {
  "simple-construction-bolt": [
    "construction.simple.implement",
    "construction.simple.plan",
    "construction.simple.test",
  ],
  "ddd-construction-bolt": [
    "construction.ddd.adr",
    "construction.ddd.domain-model",
    "construction.ddd.implement",
    "construction.ddd.technical-design",
    "construction.ddd.test",
  ],
  "spike-bolt": ["construction.spike.document", "construction.spike.explore"],
  "tdd-verified-construction-bolt": [
    "construction.tdd.plan",
    "construction.tdd.report",
    ...VERIFY_ROLES,
  ].sort(),
};

const FIXED_NOW = new Date("2026-02-03T04:05:06.000Z");

function tempBoltDir(): string {
  return join(mkdtempSync(join(tmpdir(), "freeze-")), "bolt-x");
}

function freezeOptions(
  boltDir: string,
  boltType: string,
  patch: Partial<FreezeOptions> = {},
): FreezeOptions {
  return {
    ...contextWith({ catalogue: freezeCatalogue() }),
    boltDir,
    boltId: "bolt-x",
    boltType,
    now: () => FIXED_NOW,
    ...patch,
  };
}

const fileOf = (boltDir: string): string => join(boltDir, ASSIGNMENT_FILE);

describe("bolt assignment freeze", () => {
  it("freeze lists every stage of each bolt type", async () => {
    expect(ASSIGNMENT_SCHEMA).toBe("aidlc-model-assignment/v1");
    expect(ASSIGNMENT_FILE).toBe("models/assignment.json");
    for (const [boltType, stages] of Object.entries(EXPECTED)) {
      expect([...boltTypeStages(boltType)].sort(), boltType).toEqual(stages);
      const boltDir = tempBoltDir();
      const options = freezeOptions(boltDir, boltType);
      const frozen = await freezeBolt(options);
      expect(frozen.schema, boltType).toBe(ASSIGNMENT_SCHEMA);
      expect(frozen.bolt, boltType).toBe("bolt-x");
      expect(frozen.created, boltType).toBe("2026-02-03T04:05:06.000Z");
      expect(Object.keys(frozen.stages).sort(), boltType).toEqual(stages);
      const text = readFileSync(fileOf(boltDir), "utf8");
      expect(text, boltType).toBe(serializeAssignment(frozen));
      expect(JSON.parse(text), boltType).toEqual(frozen);
      for (const stage of stages) {
        const entry = frozen.stages[stage];
        expect(entry, stage).toEqual(
          resolveStage(contextWith({ catalogue: freezeCatalogue() }), stage),
        );
        expect(entry?.tier, stage).toBe("standard");
        expect(entry?.model, stage).toBe("model-b");
        expect(entry?.provenance, stage).toBeDefined();
      }
    }
  });

  it("unknown bolt type is a validation error", async () => {
    const error = configError(thrown(() => boltTypeStages("no-such-bolt")));
    expect(error.message).toContain("no-such-bolt");
    const boltDir = tempBoltDir();
    const failure = configError(
      await thrownAsync(() =>
        freezeBolt(freezeOptions(boltDir, "no-such-bolt")),
      ),
    );
    expect(failure.message).toContain("no-such-bolt");
    expect(existsSync(fileOf(boltDir))).toBe(false);
  });

  it("frozen entry is returned after settings change", async () => {
    const boltDir = tempBoltDir();
    const stage = "construction.ddd.implement";
    const frozen = await freezeBolt(
      freezeOptions(boltDir, "ddd-construction-bolt"),
    );
    const stored = frozen.stages[stage];
    expect(stored?.tier).toBe("standard");
    const changed = {
      project: projectWith({
        stages: { [stage]: { tier: "deep" } },
        constraints: { forbidden_models: ["model-b"] },
      }),
      personal: personalWith({ stages: { [stage]: { tier: "fast" } } }),
    };
    const live = resolveStage(
      contextWith({ catalogue: freezeCatalogue(), ...changed }),
      stage,
    );
    expect(live.tier).toBe("fast");
    const read = readFrozenAssignment(boltDir);
    expect(read).toEqual(frozen);
    const result = resolveStage(
      contextWith({ catalogue: freezeCatalogue(), ...changed, frozen: read }),
      stage,
    );
    expect(stored).toBeDefined();
    expect(result).toEqual({ ...stored, source: "frozen" });
    const outside = resolveStage(
      contextWith({ catalogue: freezeCatalogue(), ...changed, frozen: read }),
      "construction.simple.plan",
    );
    expect(outside.source).toBe("resolved");
  });

  it("frozen assignment reads back and invalid files are rejected", async () => {
    const empty = tempBoltDir();
    expect(readFrozenAssignment(empty)).toBeNull();
    const boltDir = tempBoltDir();
    const frozen = await freezeBolt(freezeOptions(boltDir, "spike-bolt"));
    expect(readFrozenAssignment(boltDir)).toEqual(frozen);
    const entry = frozen.stages["construction.spike.explore"];
    expect(entry).toBeDefined();
    const variants: unknown[] = [
      "not json {",
      { ...frozen, schema: "aidlc-model-assignment/v0" },
      { ...frozen, stages: undefined },
      {
        ...frozen,
        stages: { "construction.spike.explore": { ...entry, tier: "ultra" } },
      },
      {
        ...frozen,
        stages: {
          "construction.spike.explore": { ...entry, effort: "extreme" },
        },
      },
      {
        ...frozen,
        stages: { "construction.spike.explore": { ...entry, model: "bad id" } },
      },
    ];
    for (const variant of variants) {
      const dir = tempBoltDir();
      mkdirSync(join(dir, "models"), { recursive: true });
      writeFileSync(
        fileOf(dir),
        typeof variant === "string" ? variant : JSON.stringify(variant),
      );
      const error = configError(thrown(() => readFrozenAssignment(dir)));
      expect(error.file, JSON.stringify(variant)).toContain("assignment.json");
    }
  });

  it("second freeze without force exits 5 and keeps the file", async () => {
    const boltDir = tempBoltDir();
    await freezeBolt(freezeOptions(boltDir, "spike-bolt"));
    const before = readFileSync(fileOf(boltDir));
    const error = configError(
      await thrownAsync(() =>
        freezeBolt(
          freezeOptions(boltDir, "spike-bolt", {
            personal: personalWith({ unavailable_models: ["model-b"] }),
            now: () => new Date("2027-01-01T00:00:00.000Z"),
          }),
        ),
      ),
    );
    expect(error.exitCode).toBe(5);
    expect(readFileSync(fileOf(boltDir)).equals(before)).toBe(true);
    const forced = await freezeBolt(
      freezeOptions(boltDir, "spike-bolt", {
        force: true,
        now: () => new Date("2027-01-01T00:00:00.000Z"),
      }),
    );
    expect(forced.created).toBe("2027-01-01T00:00:00.000Z");
    expect(readFileSync(fileOf(boltDir)).equals(before)).toBe(false);
    expect(readFrozenAssignment(boltDir)).toEqual(forced);
  });

  it("failure of one stage writes nothing and lists the stage", async () => {
    const pinned = (stages: string[]): BoltModels => ({
      complexity: { level: "medium", source: "rubric" },
      pin: { tier: "deep", stages },
    });
    const project = projectWith({
      on_unavailable: "fail",
      clients: {
        "client-a": {
          tiers: {
            fast: { models: ["model-a"] },
            standard: { models: ["model-b"] },
            deep: { models: [], unsupported: true },
          },
        },
      },
    });
    const boltDir = tempBoltDir();
    const error = resolutionError(
      await thrownAsync(() =>
        freezeBolt(
          freezeOptions(boltDir, "simple-construction-bolt", {
            project,
            bolt: pinned(["construction.simple.test"]),
          }),
        ),
      ),
    );
    expect(error.stages).toEqual(["construction.simple.test"]);
    expect(error.message).toContain("construction.simple.test");
    expect(error.message).not.toContain("construction.simple.plan");
    expect(existsSync(fileOf(boltDir))).toBe(false);
    const modelsDir = join(boltDir, "models");
    expect(existsSync(modelsDir) ? readdirSync(modelsDir) : []).toEqual([]);
    const two = resolutionError(
      await thrownAsync(() =>
        freezeBolt(
          freezeOptions(boltDir, "simple-construction-bolt", {
            project,
            bolt: pinned([
              "construction.simple.test",
              "construction.simple.plan",
            ]),
          }),
        ),
      ),
    );
    expect(two.stages).toEqual([
      "construction.simple.plan",
      "construction.simple.test",
    ]);
    expect(existsSync(fileOf(boltDir))).toBe(false);
  });

  it("frozen file keeps the resolution source of each entry", async () => {
    const boltDir = tempBoltDir();
    const frozen: FrozenAssignment = await freezeBolt(
      freezeOptions(boltDir, "tdd-verified-construction-bolt"),
    );
    for (const entry of Object.values(frozen.stages)) {
      expect(entry.source).toBe("resolved");
      expect(entry.notes).toEqual([]);
    }
  });
});
