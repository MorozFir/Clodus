// EN: Tests of the published JSON Schemas against the example config and the hand-written validators.
// RU: Тесты опубликованных схем JSON на примере конфигурации и рукописных валидаторов.
import { describe, expect, it } from "vitest";
import { parse as parseYaml } from "yaml";
import { validateGateReport } from "./gate-report.js";
import { validateTestLock } from "./lock.js";
import { checkSchema, fixture, readSchema } from "./test-helpers.js";

function first<T>(
  container: Record<string | number, T> | T[],
  key: string | number,
): T {
  const value = (container as Record<string | number, T>)[key];
  if (value === undefined) {
    throw new Error(`missing ${String(key)}`);
  }
  return value;
}

const NAMES = ["verification-config", "test-lock", "gate-report"] as const;

describe.each(NAMES)("schema %s", (name) => {
  const schema = readSchema(name);

  it("is a draft 2020-12 schema with an $id and title", () => {
    expect(schema.$schema).toBe("https://json-schema.org/draft/2020-12/schema");
    expect(typeof schema.$id).toBe("string");
    expect(schema.title).toMatch(/^aidlc-[a-z-]+\/v1$/);
  });

  it("pins the schema id constant", () => {
    const properties = schema.properties as Record<string, { const?: string }>;
    expect(properties.schema?.const).toBe(schema.title);
  });
});

describe("verification-config schema", () => {
  const schema = readSchema("verification-config");
  const example = parseYaml(fixture("verification.yaml")) as Record<
    string,
    unknown
  >;
  const loop = example.loop as Record<string, unknown>;
  delete loop.max_rounds;
  delete loop.max_extra_rounds;
  loop.max_fix_passes = 1;

  it("accepts the example config of design 4.15", () => {
    expect(checkSchema(schema, example)).toEqual([]);
  });

  it("rejects a string command, an out-of-range threshold and unknown keys", () => {
    const bad = structuredClone(example) as {
      profiles: { ts: { commands: Record<string, unknown> } };
      thresholds: Record<string, unknown>;
    } & Record<string, unknown>;
    bad.profiles.ts.commands.test = "npm test";
    bad.thresholds.changed_line_coverage = 1.5;
    bad.bogus = 1;
    const issues = checkSchema(schema, bad);
    expect(issues.join("\n")).toMatch(/commands\.test/);
    expect(issues.join("\n")).toMatch(/changed_line_coverage/);
    expect(issues.join("\n")).toMatch(/bogus/);
  });
});

describe("hand-written validators agree with the schemas", () => {
  const lock = {
    schema: "aidlc-test-lock/v1",
    bolt: "b",
    epoch: 2,
    created: "2026-10-05T14:00:00Z",
    test_globs: ["**/*.test.ts"],
    files: {
      "a.test.ts": {
        sha256: "a".repeat(64),
        tests: ["t"],
        assertions: 1,
        skip_markers: 0,
      },
    },
    amendments: [
      { epoch: 2, kind: "extension", findings: ["f-1"], files: ["a.test.ts"] },
    ],
  };
  const report = {
    schema: "aidlc-gate-report/v1",
    gate: "red",
    bolt: "b",
    round: 0,
    attempt: 1,
    created: "2026-10-05T14:00:00Z",
    ok: true,
    exit_code: 0,
    profile: "ts",
    steps: [{ name: "tests", status: "pass" }],
    reviewed_tree: null,
  };

  it("accepts a valid lock and report in both", () => {
    expect(checkSchema(readSchema("test-lock"), lock)).toEqual([]);
    expect(validateTestLock(lock)).toEqual([]);
    expect(checkSchema(readSchema("gate-report"), report)).toEqual([]);
    expect(validateGateReport(report)).toEqual([]);
  });

  const lockMutations: [string, (value: Record<string, unknown>) => void][] = [
    [
      "wrong schema id",
      (v) => {
        v.schema = "x";
      },
    ],
    [
      "epoch zero",
      (v) => {
        v.epoch = 0;
      },
    ],
    [
      "missing files",
      (v) => {
        delete v.files;
      },
    ],
    [
      "bad sha",
      (v) => {
        first(
          v.files as Record<string, { sha256: string }>,
          "a.test.ts",
        ).sha256 = "zz";
      },
    ],
    [
      "negative assertions",
      (v) => {
        first(
          v.files as Record<string, { assertions: number }>,
          "a.test.ts",
        ).assertions = -1;
      },
    ],
    [
      "unknown amendment kind",
      (v) => {
        first(v.amendments as { kind: string }[], 0).kind = "other";
      },
    ],
    [
      "extra key",
      (v) => {
        v.extra = true;
      },
    ],
  ];
  it.each(lockMutations)("rejects a lock with %s in both", (_label, mutate) => {
    const copy = structuredClone(lock) as Record<string, unknown>;
    mutate(copy);
    expect(checkSchema(readSchema("test-lock"), copy)).not.toEqual([]);
    expect(validateTestLock(copy)).not.toEqual([]);
  });

  const reportMutations: [string, (value: Record<string, unknown>) => void][] =
    [
      [
        "wrong schema id",
        (v) => {
          v.schema = "x";
        },
      ],
      [
        "unknown gate",
        (v) => {
          v.gate = "blue";
        },
      ],
      [
        "exit code 1",
        (v) => {
          v.exit_code = 1;
        },
      ],
      [
        "missing steps",
        (v) => {
          delete v.steps;
        },
      ],
      [
        "bad step status",
        (v) => {
          first(v.steps as { status: string }[], 0).status = "maybe";
        },
      ],
      [
        "bad tree id",
        (v) => {
          v.reviewed_tree = "nothex";
        },
      ],
      [
        "extra key",
        (v) => {
          v.extra = true;
        },
      ],
    ];
  it.each(reportMutations)(
    "rejects a report with %s in both",
    (_label, mutate) => {
      const copy = structuredClone(report) as Record<string, unknown>;
      mutate(copy);
      expect(checkSchema(readSchema("gate-report"), copy)).not.toEqual([]);
      expect(validateGateReport(copy)).not.toEqual([]);
    },
  );
});
