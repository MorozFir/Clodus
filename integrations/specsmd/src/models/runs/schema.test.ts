// EN: The published schema `aidlc-model-run/v1` agrees with the hand-written validator (decision D1).
// RU: Опубликованная схема `aidlc-model-run/v1` согласуется с рукописным валидатором (решение D1).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { PACKAGE_ROOT } from "../../shared/test-helpers.js";
import { checkSchema } from "../../gate/tests/test-helpers.js";
import { validateRunRecord } from "./log.js";
import {
  NO_USAGE,
  RECORD_KEYS,
  RUNS_BASE,
  cleanupTempDirs,
  fixtureRecords,
  makeRecord,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

// EN: Read inside the tests so that a missing or incomplete schema fails an assertion, not the import.
// RU: Читается внутри тестов, чтобы отсутствующая или неполная схема роняла проверку, а не импорт.
function loadSchema(): Record<string, unknown> {
  return JSON.parse(
    readFileSync(
      join(PACKAGE_ROOT, "src", "schema", "model-run.schema.json"),
      "utf8",
    ),
  ) as Record<string, unknown>;
}

describe("model-run.schema.json", () => {
  it("model-run schema agrees with the validator", () => {
    const schema = loadSchema();
    expect(String(schema["$schema"])).toContain("json-schema.org");
    expect(JSON.stringify(schema)).toContain("aidlc-model-run/v1");
    expect(schema["type"]).toBe("object");
    expect(schema["additionalProperties"]).toBe(false);
    expect(Object.keys(schema["properties"] as object).sort()).toEqual(
      [...RECORD_KEYS].sort(),
    );
    expect([...(schema["required"] as string[])].sort()).toEqual(
      [...RECORD_KEYS].sort(),
    );

    const base = makeRecord();
    const accepted: unknown[] = [
      base,
      makeRecord({
        bolt: null,
        intent: "demo-intent",
        client: null,
        tier: null,
        model: null,
        observed_model: null,
        effort: null,
        complexity: null,
        provenance: null,
        usage: NO_USAGE,
        cost_usd: null,
      }),
      makeRecord({
        outcome: "failed",
        failure: "unknown-model",
        gate: "failed",
        usage: { input_tokens: 0, output_tokens: null },
        cost_usd: 0,
      }),
      ...fixtureRecords(
        RUNS_BASE,
        "memory-bank/bolts/mixed-bolt/model-runs.jsonl",
      ),
      ...fixtureRecords(
        RUNS_BASE,
        "memory-bank/intents/demo-intent/model-runs.jsonl",
      ),
    ];
    for (const value of accepted) {
      expect(validateRunRecord(value).ok).toBe(true);
      expect(checkSchema(schema, value)).toEqual([]);
    }

    const rejected: [string, unknown][] = [
      ["ts format", { ...base, ts: "2026-10-05 14:00:00" }],
      ["executor", { ...base, executor: "robot" }],
      ["tier", { ...base, tier: "ultra" }],
      ["effort", { ...base, effort: "extreme" }],
      ["outcome", { ...base, outcome: "done" }],
      ["gate", { ...base, gate: "maybe" }],
      ["failure", { ...base, outcome: "failed", failure: "weird" }],
      ["model id", { ...base, model: "bad model" }],
      ["observed model id", { ...base, observed_model: "a;b" }],
      [
        "complexity level",
        { ...base, complexity: { level: "huge", source: "rubric" } },
      ],
      [
        "provenance field",
        { ...base, provenance: { tier: "catalogue", effort: "tier_effort" } },
      ],
      [
        "negative tokens",
        { ...base, usage: { input_tokens: -1, output_tokens: 1 } },
      ],
      [
        "fractional tokens",
        { ...base, usage: { input_tokens: 1, output_tokens: 1.5 } },
      ],
      [
        "string tokens",
        { ...base, usage: { input_tokens: "1", output_tokens: 1 } },
      ],
      [
        "extra usage key",
        { ...base, usage: { input_tokens: 1, output_tokens: 1, total: 2 } },
      ],
      ["negative cost", { ...base, cost_usd: -1 }],
      ["unknown key", { ...base, extra: 1 }],
      ["prompt key", { ...base, prompt: "text" }],
      ["not an object", "text"],
    ];
    for (const [name, value] of rejected) {
      expect(validateRunRecord(value).ok, `validator: ${name}`).toBe(false);
      expect(
        checkSchema(schema, value).length,
        `schema: ${name}`,
      ).toBeGreaterThan(0);
    }

    const properties = schema["properties"] as Record<
      string,
      Record<string, unknown>
    >;
    expect(properties["notes"]?.["maxItems"]).toBe(20);
    expect(
      (properties["notes"]?.["items"] as Record<string, unknown>)["maxLength"],
    ).toBe(200);
    const usage = properties["usage"] ?? {};
    expect(usage["additionalProperties"]).toBe(false);
  });
});
