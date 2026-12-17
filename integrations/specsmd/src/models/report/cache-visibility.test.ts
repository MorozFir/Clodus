import fc from "fast-check";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, assert, describe, expect, it } from "vitest";
import { buildReport, costAt, renderReport } from "./report.js";
import { serializeRunRecord, validateRunRecord } from "../runs/log.js";
import { readTranscriptUsage } from "../runs/transcript.js";
import { totalInputTokens } from "../runs/usage.js";
import type { CachedUsage, RunUsage } from "../runs/types.js";
import { checkSchema } from "../../gate/tests/test-helpers.js";
import { PACKAGE_ROOT } from "../../shared/test-helpers.js";
import {
  cleanupTempDirs,
  makeRunsRoot,
  makeRecord,
  runIn,
  writeIn,
  boltRunsFile,
} from "../runs/test-helpers.js";

afterEach(cleanupTempDirs);
const prices = { "model-b": { input: 1, output: 1 } };
const splitUsage = (five = 20, hour = 30, unknown = 0): RunUsage =>
  ({
    input_tokens: 10,
    output_tokens: 0,
    cache_creation_input_tokens: five + hour + unknown,
    cache_read_input_tokens: 40,
    cache_creation: {
      ephemeral_5m_input_tokens: five,
      ephemeral_1h_input_tokens: hour,
    },
  }) as RunUsage;
const reportOf = (usage: RunUsage) =>
  buildReport({ records: [makeRecord({ usage })], prices, signals: [] });
const schema = () =>
  JSON.parse(
    readFileSync(
      join(PACKAGE_ROOT, "src/schema/model-run.schema.json"),
      "utf8",
    ),
  ) as Record<string, unknown>;

describe("cache visibility", () => {
  it("exposes hit rate and TTL writes per model and stage", () => {
    const report = reportOf(splitUsage());
    for (const rows of [report.by_model, report.by_stage])
      expect(rows[0]).toMatchObject({
        cache_hit_rate: 0.4,
        cache_creation_5m_input_tokens: 20,
        cache_creation_1h_input_tokens: 30,
        cache_creation_unknown_input_tokens: 0,
        input_tokens: 100,
      });
    const text = renderReport(report);
    expect(text).toMatch(/hit rate/i);
    expect(text).toMatch(/40(?:\.0+)?%/);
    expect(text).toMatch(/5m.*20/);
    expect(text).toMatch(/1h.*30/);
  });
  it("reports unknown hit rate for zero denominator and absent cache knowledge", () => {
    for (const usage of [
      {
        input_tokens: 0,
        output_tokens: 0,
        cache_read_input_tokens: 0,
        cache_creation_input_tokens: 0,
      },
      { input_tokens: 10, output_tokens: 0 },
    ] as RunUsage[]) {
      const report = reportOf(usage);
      for (const rows of [report.by_model, report.by_stage])
        expect(rows[0]).toMatchObject({ cache_hit_rate: null });
      expect(renderReport(report)).toMatch(/hit rate[^\n]*unknown/i);
    }
  });
  it("prices known one hour writes independently of unsplit remainder", () => {
    const usage = splitUsage(20, 30, 50);
    expect(costAt("model-b", usage, prices)).toBeCloseTo(
      (10 + 20 * 1.25 + 30 * 2 + 50 * 1.25 + 40 * 0.1) / 1e6,
      12,
    );
    const report = reportOf(usage);
    expect(report.by_model[0]).toMatchObject({
      cache_creation_input_tokens: 100,
      cache_creation_5m_input_tokens: 20,
      cache_creation_1h_input_tokens: 30,
      cache_creation_unknown_input_tokens: 50,
    });
  });
  it("keeps legacy writes unknown when aggregated with split records", () => {
    const legacy = {
      input_tokens: 10,
      output_tokens: 0,
      cache_creation_input_tokens: 50,
      cache_read_input_tokens: 0,
    };
    const report = buildReport({
      records: [
        makeRecord({ usage: splitUsage() }),
        makeRecord({ usage: legacy }),
      ],
      prices,
      signals: [],
    });
    expect(report.by_model[0]).toMatchObject({
      cache_creation_5m_input_tokens: 20,
      cache_creation_1h_input_tokens: 30,
      cache_creation_unknown_input_tokens: 50,
      input_tokens: 160,
      cache_hit_rate: 0.25,
    });
    expect(renderReport(report)).toMatch(/unknown[^\n]*50|50[^\n]*unknown/i);
    expect(report.totals.cost_usd).toBeCloseTo(
      (20 + 25 + 60 + 62.5 + 4) / 1e6,
      12,
    );
  });
  it("round trips provider TTL fields through runtime validator serializer and schema", () => {
    const record = makeRecord({ usage: splitUsage(20, 30, 5) });
    expect(validateRunRecord(record).ok).toBe(true);
    expect(checkSchema(schema(), record)).toEqual([]);
    const decoded = JSON.parse(serializeRunRecord(record)) as {
      usage: unknown;
    };
    expect(decoded.usage).toEqual(record.usage);
  });
  it("rejects negative fractional contradictory and unknown nested TTL counts", () => {
    for (const cache_creation of [
      { ephemeral_5m_input_tokens: -1, ephemeral_1h_input_tokens: 0 },
      { ephemeral_5m_input_tokens: 0.5, ephemeral_1h_input_tokens: 0 },
      { ephemeral_5m_input_tokens: 20, ephemeral_1h_input_tokens: 31 },
      {
        ephemeral_5m_input_tokens: 20,
        ephemeral_1h_input_tokens: 30,
        extra: 0,
      },
    ]) {
      const usage = { ...splitUsage(), cache_creation };
      const record = makeRecord({ usage });
      expect(validateRunRecord(record).ok).toBe(false);
    }
  });
  it("preserves mixed split and unsplit transcript messages without duplicate writes", async () => {
    const root = makeRunsRoot();
    const file = "usage.jsonl";
    const line = (id: string, usage: CachedUsage) =>
      JSON.stringify({
        type: "assistant",
        message: { id, model: "model-b", role: "assistant", usage },
      });
    writeIn(
      root,
      file,
      [
        line("a", splitUsage()),
        line("b", {
          input_tokens: 5,
          output_tokens: 1,
          cache_creation_input_tokens: 7,
          cache_read_input_tokens: 0,
        }),
        line("a", splitUsage()),
      ].join("\n"),
    );
    const result = await readTranscriptUsage(join(root, file));
    expect(result.usage).toMatchObject({
      input_tokens: 15,
      output_tokens: 1,
      cache_creation_input_tokens: 57,
      cache_read_input_tokens: 40,
      cache_creation: {
        ephemeral_5m_input_tokens: 20,
        ephemeral_1h_input_tokens: 30,
      },
    });
    expect(reportOf(result.usage).by_model[0]).toMatchObject({
      cache_creation_unknown_input_tokens: 7,
    });
    expect(totalInputTokens(result.usage)).toBe(112);
  });
  it("record input file preserves TTL split and report CLI prints model stage metrics", async () => {
    const root = makeRunsRoot();
    writeIn(root, "usage.json", JSON.stringify({ usage: splitUsage() }));
    const result = await runIn(root, [
      "record",
      "--bolt",
      "rec-bolt",
      "--stage",
      "verify.implementer",
      "--executor",
      "session",
      "--outcome",
      "completed",
      "--observed-model",
      "model-b",
      "--input",
      "usage.json",
    ]);
    expect(result.code, result.stderr).toBe(0);
    expect(
      (
        JSON.parse(
          readFileSync(boltRunsFile(root, "rec-bolt"), "utf8").trim(),
        ) as { usage: unknown }
      ).usage,
    ).toEqual(splitUsage());
    for (const json of [false, true]) {
      const result = await runIn(root, [
        "report",
        "--bolt",
        "rec-bolt",
        ...(json ? ["--json"] : []),
      ]);
      expect(result.code, result.stderr).toBe(0);
      if (json) {
        const data = JSON.parse(result.stdout) as {
          report: { by_model: unknown[]; by_stage: unknown[] };
        };
        for (const rows of [data.report.by_model, data.report.by_stage])
          expect(rows[0]).toMatchObject({
            cache_hit_rate: 0.4,
            cache_creation_1h_input_tokens: 30,
          });
      } else {
        expect(result.stdout).toMatch(/hit rate/i);
        expect(result.stdout).toMatch(/notional/i);
      }
    }
  });
  it("unknown model price is disclosed alongside notional subscription amounts", () => {
    const report = buildReport({
      records: [
        makeRecord({
          model: "unpriced",
          observed_model: null,
          usage: splitUsage(),
        }),
      ],
      prices,
      signals: [],
    });
    expect(report.by_model[0]?.cost_usd).toBeNull();
    const text = renderReport(report);
    expect(text).toMatch(/unknown/);
    expect(text).toMatch(/notional/i);
    expect(text).not.toMatch(/total cost[: ]+\$?0(?:\.0+)?(?:\s|$)/i);
  });
  it("bounded TTL accounting conserves writes input and prices property", () => {
    try {
      fc.assert(
        fc.property(
          fc.record({
            five: fc.integer({ min: 0, max: 10000 }),
            hour: fc.integer({ min: 1, max: 10000 }),
            unknown: fc.integer({ min: 0, max: 10000 }),
          }),
          ({ five, hour, unknown }) => {
            const usage = splitUsage(five, hour, unknown);
            const report = reportOf(usage);
            const row = report.by_model[0];
            expect(row).toMatchObject({
              cache_creation_5m_input_tokens: five,
              cache_creation_1h_input_tokens: hour,
              cache_creation_unknown_input_tokens: unknown,
              input_tokens: 50 + five + hour + unknown,
            });
            expect(totalInputTokens(usage)).toBe(50 + five + hour + unknown);
            expect(costAt("model-b", usage, prices)).toBeCloseTo(
              (10 + five * 1.25 + hour * 2 + unknown * 1.25 + 4) / 1e6,
              12,
            );
          },
        ),
        { seed: 67103, numRuns: 30 },
      );
    } catch (error) {
      assert.fail(String(error));
    }
  });
});
