// EN: Tests of the cost and quality report: tables, totals, unknown usage and price, baseline and quality signals (cost-quality-report).
// RU: Тесты отчета о стоимости и качестве: таблицы, итоги, неизвестные расход и цена, базовая модель и сигналы качества (cost-quality-report).
import fc from "fast-check";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  buildReport,
  priceOf,
  readQualitySignals,
  renderReport,
  type CostRow,
  type QualitySignals,
  type Report,
} from "./report.js";
import {
  NO_USAGE,
  PRICES,
  PROJECT_REL,
  RUNS_BASE,
  cleanupTempDirs,
  expectedQuality,
  fixtureRecords,
  keysSortedDeep,
  makeRecord,
  makeRunsRoot,
  parseJson,
  patchIn,
  runArb,
  runIn,
  unavailableQuality,
  writeIn,
  writeVerification,
} from "../runs/test-helpers.js";

afterEach(cleanupTempDirs);

const MIXED = "memory-bank/bolts/mixed-bolt/model-runs.jsonl";

type Expected = [
  key: string,
  runs: number,
  input: number,
  output: number,
  cost: number | null,
];

// EN: Cost tables of `mixed-bolt` (records with known usage only), prices of the fixture project.
// RU: Таблицы стоимости `mixed-bolt` (только записи с известным расходом), цены проекта-фикстуры.
const BY_STAGE: Expected[] = [
  ["construction.tdd.plan", 1, 1_000_000, 100_000, 22.5],
  ["master.route", 1, 30_000, 5_000, null],
  ["verify.finding-refuter", 1, 20_000, 4_000, 0.6],
  ["verify.functional-verifier", 1, 50_000, 10_000, 0.2],
  ["verify.implementer", 2, 500_000, 120_000, 3.3],
  ["verify.test-author", 1, 200_000, 50_000, 1.35],
];
const BY_TIER: Expected[] = [
  ["deep", 3, 1_070_000, 114_000, 23.3],
  ["fast", 1, 30_000, 5_000, null],
  ["standard", 3, 700_000, 170_000, 4.65],
];
const BY_MODEL: Expected[] = [
  ["model-b", 3, 700_000, 170_000, 4.65],
  ["model-c", 1, 50_000, 10_000, 0.2],
  ["model-d", 2, 1_020_000, 104_000, 23.1],
  ["model-e", 1, 30_000, 5_000, null],
];
const UNKNOWN_USAGE = [
  {
    executor: "subagent",
    stage: "verify.edge-case-auditor",
    ts: "2026-10-14T10:00:00Z",
  },
];

function expectRows(
  rows: readonly CostRow[],
  expected: readonly Expected[],
): void {
  expect(rows.map((row) => row.key)).toEqual(expected.map((row) => row[0]));
  expected.forEach(([key, runs, input, output, cost], index) => {
    const row = rows[index];
    expect(row?.runs, key).toBe(runs);
    expect(row?.input_tokens, key).toBe(input);
    expect(row?.output_tokens, key).toBe(output);
    if (cost === null) {
      expect(row?.cost_usd, key).toBeNull();
    } else {
      expect(row?.cost_usd, key).toBeCloseTo(cost, 6);
    }
  });
}

function expectMixed(report: Report): void {
  expectRows(report.by_stage, BY_STAGE);
  expectRows(report.by_tier, BY_TIER);
  expectRows(report.by_model, BY_MODEL);
  expect(report.totals.runs).toBe(7);
  expect(report.totals.input_tokens).toBe(1_800_000);
  expect(report.totals.output_tokens).toBe(289_000);
  expect(report.totals.cost_usd).toBeCloseTo(27.95, 6);
  expect(report.totals.price_unknown).toBe(1);
  expect(report.usage_unknown).toEqual(UNKNOWN_USAGE);
}

async function reportJson(
  root: string,
  argv: readonly string[],
): Promise<{ code: number; report: Report; json: Record<string, unknown> }> {
  const run = await runIn(root, ["report", ...argv, "--json"]);
  expect(run.code, run.stderr).toBe(0);
  const json = parseJson(run.stdout);
  return { code: run.code, report: json["report"] as Report, json };
}

describe("priceOf", () => {
  it("model without a price has unknown cost", () => {
    expect(
      priceOf(makeRecord({ model: "model-e", observed_model: null }), PRICES),
    ).toBeNull();
    expect(
      priceOf(makeRecord({ model: null, observed_model: null }), PRICES),
    ).toBeNull();
    expect(priceOf(makeRecord({ usage: NO_USAGE }), PRICES)).toBeNull();
    expect(
      priceOf(
        makeRecord({ usage: { input_tokens: 10, output_tokens: null } }),
        PRICES,
      ),
    ).toBeNull();
    expect(
      priceOf(
        makeRecord({ usage: { input_tokens: null, output_tokens: 10 } }),
        PRICES,
      ),
    ).toBeNull();
    expect(
      priceOf(makeRecord({ model: "model-b", observed_model: null }), {}),
    ).toBeNull();
  });

  it("prices tokens per million at the observed model, else at the assigned one", () => {
    const assigned = makeRecord({
      model: "model-b",
      observed_model: null,
      usage: { input_tokens: 100, output_tokens: 20 },
      cost_usd: 123,
    });
    expect(priceOf(assigned, PRICES)).toBeCloseTo(0.0006, 10);
    const observed = { ...assigned, observed_model: "model-d" };
    expect(priceOf(observed, PRICES)).toBeCloseTo(0.003, 10);
    const zero = makeRecord({ usage: { input_tokens: 0, output_tokens: 0 } });
    expect(priceOf(zero, PRICES)).toBe(0);
  });
});

describe("buildReport", () => {
  it("builds cost tables, totals and unknown usage from fixture records", () => {
    const records = fixtureRecords(RUNS_BASE, MIXED);
    const signals = [expectedQuality("mixed-bolt")];
    const report = buildReport({ records, prices: PRICES, signals });
    expectMixed(report);
    expect(report.quality).toEqual(signals);
    expect(report.baseline).toBeNull();
    const tableInput = (rows: readonly CostRow[]): number =>
      rows.reduce((sum, row) => sum + row.input_tokens, 0);
    expect(tableInput(report.by_stage)).toBe(report.totals.input_tokens);
    expect(tableInput(report.by_tier)).toBe(report.totals.input_tokens);
    expect(tableInput(report.by_model)).toBe(report.totals.input_tokens);
  });

  it("recomputes costs from tokens and the current prices, not from the stored cost", () => {
    const record = makeRecord({
      model: "model-b",
      observed_model: null,
      usage: { input_tokens: 1_000_000, output_tokens: 0 },
      cost_usd: 999,
    });
    const report = buildReport({
      records: [record],
      prices: PRICES,
      signals: [],
    });
    expect(report.totals.cost_usd).toBeCloseTo(3, 8);
    const doubled = buildReport({
      records: [record],
      prices: { "model-b": { input: 6, output: 15 } },
      signals: [],
    });
    expect(doubled.totals.cost_usd).toBeCloseTo(6, 8);
  });

  it("baseline reprices tokens at the first candidate of the tier", () => {
    const records = fixtureRecords(RUNS_BASE, MIXED);
    const report = buildReport({
      records,
      prices: PRICES,
      baseline: { tier: "deep", model: "model-d" },
      signals: [],
    });
    expect(report.baseline).not.toBeNull();
    expect(report.baseline?.tier).toBe("deep");
    expect(report.baseline?.model).toBe("model-d");
    expect(report.baseline?.baseline_usd).toBeCloseTo(47.85, 6);
    expect(report.baseline?.actual_usd).toBeCloseTo(27.95, 6);
    expect(report.baseline?.difference_usd).toBeCloseTo(-19.9, 6);
    expect(report.baseline?.percent).toBeCloseTo(-41.59, 1);
  });

  it("baseline without a price gives unknown baseline figures", () => {
    const report = buildReport({
      records: fixtureRecords(RUNS_BASE, MIXED),
      prices: PRICES,
      baseline: { tier: "deep", model: "model-e" },
      signals: [],
    });
    expect(report.baseline).toMatchObject({
      tier: "deep",
      model: "model-e",
      baseline_usd: null,
      difference_usd: null,
      percent: null,
    });
  });

  it("records without usage are listed and excluded from totals", () => {
    const known = makeRecord({
      model: "model-b",
      observed_model: null,
      usage: { input_tokens: 1000, output_tokens: 100 },
    });
    const gone = makeRecord({
      ts: "2026-10-05T15:00:00Z",
      stage: "verify.test-author",
      executor: "orca",
      usage: NO_USAGE,
      cost_usd: null,
    });
    const other = makeRecord({
      ts: "2026-10-05T16:00:00Z",
      stage: "verify.finding-refuter",
      executor: "subagent",
      usage: NO_USAGE,
      cost_usd: null,
    });
    const report = buildReport({
      records: [known, gone, other],
      prices: PRICES,
      signals: [],
    });
    expect(report.usage_unknown).toEqual([
      {
        ts: "2026-10-05T15:00:00Z",
        stage: "verify.test-author",
        executor: "orca",
      },
      {
        ts: "2026-10-05T16:00:00Z",
        stage: "verify.finding-refuter",
        executor: "subagent",
      },
    ]);
    expect(report.totals.runs).toBe(1);
    expect(report.totals.input_tokens).toBe(1000);
    expect(report.totals.output_tokens).toBe(100);
    expect(report.totals.cost_usd).toBeCloseTo(0.0045, 8);
    expect(report.by_stage.map((row) => row.key)).toEqual([
      "verify.implementer",
    ]);
  });

  it("token totals equal the sums over the records with known usage (property)", () => {
    const example = buildReport({
      records: [makeRecord(), makeRecord({ usage: NO_USAGE, cost_usd: null })],
      prices: PRICES,
      signals: [],
    });
    expect(example.totals.input_tokens).toBe(100);
    expect(example.usage_unknown).toHaveLength(1);
    fc.assert(
      fc.property(fc.array(runArb, { maxLength: 12 }), (records) => {
        const report = buildReport({ records, prices: PRICES, signals: [] });
        const known = records.filter(
          (record) =>
            record.usage.input_tokens !== null &&
            record.usage.output_tokens !== null,
        );
        const sum = (
          pick: (record: (typeof records)[number]) => number | null,
        ): number =>
          known.reduce((total, record) => total + (pick(record) ?? 0), 0);
        expect(report.totals.runs).toBe(known.length);
        expect(report.totals.input_tokens).toBe(
          sum((r) => r.usage.input_tokens),
        );
        expect(report.totals.output_tokens).toBe(
          sum((r) => r.usage.output_tokens),
        );
        expect(report.usage_unknown).toHaveLength(
          records.length - known.length,
        );
        expect(report.by_stage.reduce((t, row) => t + row.runs, 0)).toBe(
          known.length,
        );
      }),
    );
  });
});

describe("readQualitySignals", () => {
  it("counts gates, rounds, escalations and confirmed findings from verification files", () => {
    const root = makeRunsRoot();
    writeVerification(root, "mixed-bolt");
    writeIn(
      root,
      "memory-bank/bolts/mixed-bolt/verification/gates/notes.json",
      JSON.stringify({ ok: false }),
    );
    const signals = readQualitySignals(
      join(root, "memory-bank", "bolts", "mixed-bolt"),
      "mixed-bolt",
    );
    expect(signals).toEqual(expectedQuality("mixed-bolt"));
  });

  it("a bolt without verification files has no verification data", () => {
    const root = makeRunsRoot();
    const signals: QualitySignals = readQualitySignals(
      join(root, "memory-bank", "bolts", "empty-bolt"),
      "empty-bolt",
    );
    expect(signals).toEqual(unavailableQuality("empty-bolt"));
    mkdirSync(join(root, "memory-bank", "bolts", "empty-bolt", "verification"));
    expect(
      readQualitySignals(
        join(root, "memory-bank", "bolts", "empty-bolt"),
        "empty-bolt",
      ).available,
    ).toBe(true);
  });
});

describe("report command", () => {
  it("report prints cost per stage tier and model and quality signals", async () => {
    const root = makeRunsRoot();
    writeVerification(root, "mixed-bolt");
    const { code, report, json } = await reportJson(root, [
      "--bolt",
      "mixed-bolt",
    ]);
    expect(code).toBe(0);
    expect(json["schema"]).toBe("aidlc-models-result/v1");
    expect(json["command"]).toBe("report");
    expect(json["ok"]).toBe(true);
    expectMixed(report);
    expect(report.quality).toEqual([expectedQuality("mixed-bolt")]);
    expect(report.baseline).toBeNull();
    expect(keysSortedDeep(report)).toBe(true);

    const text = await runIn(root, ["report", "--bolt", "mixed-bolt"]);
    expect(text.code).toBe(0);
    for (const [key] of [...BY_STAGE, ...BY_TIER, ...BY_MODEL]) {
      expect(text.stdout, key).toContain(key);
    }
    expect(text.stdout).toContain("27.95");
    expect(text.stdout).toContain("22.5");
    expect(text.stdout).toMatch(/gates?/i);
    expect(text.stdout).toMatch(/rounds?/i);
    expect(text.stdout).toMatch(/escalations?/i);
    expect(text.stdout).toMatch(/confirmed/i);
  });

  it("renders the same report as text from the report data", async () => {
    const root = makeRunsRoot();
    writeVerification(root, "mixed-bolt");
    const { report } = await reportJson(root, ["--bolt", "mixed-bolt"]);
    const text = await runIn(root, ["report", "--bolt", "mixed-bolt"]);
    expect(text.stdout.trimEnd()).toBe(renderReport(report).trimEnd());
  });

  it("baseline reprices tokens at the first candidate of the tier", async () => {
    const root = makeRunsRoot();
    const { code, report } = await reportJson(root, [
      "--bolt",
      "mixed-bolt",
      "--baseline",
      "deep",
    ]);
    expect(code).toBe(0);
    expect(report.baseline?.tier).toBe("deep");
    expect(report.baseline?.model).toBe("model-d");
    expect(report.baseline?.baseline_usd).toBeCloseTo(47.85, 6);
    expect(report.baseline?.actual_usd).toBeCloseTo(27.95, 6);
    expect(report.baseline?.difference_usd).toBeCloseTo(-19.9, 6);
    expect(report.baseline?.percent).toBeCloseTo(-41.59, 1);

    const text = await runIn(root, [
      "report",
      "--bolt",
      "mixed-bolt",
      "--baseline",
      "deep",
    ]);
    expect(text.code).toBe(0);
    expect(text.stdout).toContain("model-d");
    expect(text.stdout).toContain("47.85");
    expect(text.stdout).toContain("-19.9");
  });

  it("a baseline model without a price prints baseline cost unknown", async () => {
    const root = makeRunsRoot();
    patchIn(root, PROJECT_REL, "  model-d: { input: 15, output: 75 }\n", "");
    const text = await runIn(root, [
      "report",
      "--bolt",
      "mixed-bolt",
      "--baseline",
      "deep",
    ]);
    expect(text.code).toBe(0);
    expect(text.stdout).toContain("baseline cost unknown");
    const { report } = await reportJson(root, [
      "--bolt",
      "mixed-bolt",
      "--baseline",
      "deep",
    ]);
    expect(report.baseline?.baseline_usd).toBeNull();
    expect(report.baseline?.difference_usd).toBeNull();
  });

  it("rejects a baseline that is not a tier or has no candidate with exit 5", async () => {
    const root = makeRunsRoot();
    const turbo = await runIn(root, [
      "report",
      "--bolt",
      "mixed-bolt",
      "--baseline",
      "turbo",
    ]);
    expect(turbo.code).toBe(5);
    patchIn(
      root,
      PROJECT_REL,
      "      deep: { models: [model-d, model-e] }\n",
      "",
    );
    const none = await runIn(root, [
      "report",
      "--bolt",
      "mixed-bolt",
      "--baseline",
      "deep",
    ]);
    expect(none.code).toBe(5);
    expect(none.stderr).toContain("client-a");
    expect(none.stderr).toContain("deep");
  });

  it("records without usage are listed and excluded from totals", async () => {
    const root = makeRunsRoot();
    const { report } = await reportJson(root, ["--bolt", "mixed-bolt"]);
    expect(report.usage_unknown).toEqual(UNKNOWN_USAGE);
    expect(report.totals.input_tokens).toBe(1_800_000);
    expect(report.by_stage.map((row) => row.key)).not.toContain(
      "verify.edge-case-auditor",
    );
    const text = await runIn(root, ["report", "--bolt", "mixed-bolt"]);
    expect(text.stdout).toContain("usage unknown");
    expect(text.stdout).toContain("verify.edge-case-auditor");
    expect(text.stdout).toContain("2026-10-14T10:00:00Z");
  });

  it("model without a price has unknown cost", async () => {
    const root = makeRunsRoot();
    const { report } = await reportJson(root, ["--bolt", "mixed-bolt"]);
    expect(
      report.by_model.find((row) => row.key === "model-e")?.cost_usd,
    ).toBeNull();
    expect(report.totals.price_unknown).toBe(1);
    expect(report.totals.cost_usd).toBeCloseTo(27.95, 6);
    const text = await runIn(root, ["report", "--bolt", "mixed-bolt"]);
    const line = text.stdout.split("\n").find((row) => row.includes("model-e"));
    expect(line).toBeDefined();
    expect(line).toContain("unknown");
    expect(text.stdout).toContain("price unknown");
  });

  it("reprices from the current price table", async () => {
    const root = makeRunsRoot();
    patchIn(
      root,
      PROJECT_REL,
      "model-b: { input: 3, output: 15 }",
      "model-b: { input: 30, output: 150 }",
    );
    const { report } = await reportJson(root, ["--bolt", "mixed-bolt"]);
    const row = report.by_model.find((entry) => entry.key === "model-b");
    expect(row?.cost_usd).toBeCloseTo(46.5, 6);
  });

  it("an intent report adds its own records and the bolts of the intent only", async () => {
    const root = makeRunsRoot();
    writeVerification(root, "mixed-bolt");
    const { code, report } = await reportJson(root, [
      "--intent",
      "demo-intent",
    ]);
    expect(code).toBe(0);
    expect(report.totals.runs).toBe(9);
    expect(report.totals.input_tokens).toBe(2_900_000);
    expect(report.totals.output_tokens).toBe(299_000);
    expect(report.totals.cost_usd).toBeCloseTo(31.1, 6);
    expect(report.totals.price_unknown).toBe(1);
    expect(report.usage_unknown).toEqual(UNKNOWN_USAGE);
    const implementer = report.by_stage.find(
      (row) => row.key === "verify.implementer",
    );
    expect(implementer?.runs).toBe(3);
    expect(implementer?.input_tokens).toBe(1_500_000);
    expect(report.by_stage.map((row) => row.key)).toContain(
      "construction.tdd.report",
    );
    expect(report.quality.map((entry) => entry.bolt)).toEqual([
      "empty-bolt",
      "mixed-bolt",
      "rec-bolt",
      "second-bolt",
    ]);
    expect(report.quality.map((entry) => entry.available)).toEqual([
      false,
      true,
      false,
      false,
    ]);
    expect(report.quality[1]).toEqual(expectedQuality("mixed-bolt"));
  });

  it("a bolt without verification data is reported as such", async () => {
    const root = makeRunsRoot();
    const { report } = await reportJson(root, ["--bolt", "second-bolt"]);
    expect(report.quality).toEqual([unavailableQuality("second-bolt")]);
    const text = await runIn(root, ["report", "--bolt", "second-bolt"]);
    expect(text.stdout).toContain("no verification data");
  });

  it("refuses bad targets and invalid record lines with exit 5", async () => {
    const root = makeRunsRoot();
    expect((await runIn(root, ["report"])).code).toBe(5);
    expect(
      (
        await runIn(root, [
          "report",
          "--bolt",
          "mixed-bolt",
          "--intent",
          "demo-intent",
        ])
      ).code,
    ).toBe(5);
    expect((await runIn(root, ["report", "--bolt", "ghost-bolt"])).code).toBe(
      5,
    );
    expect(
      (await runIn(root, ["report", "--intent", "ghost-intent"])).code,
    ).toBe(5);
    writeFileSync(
      join(root, "memory-bank", "bolts", "empty-bolt", "model-runs.jsonl"),
      `${JSON.stringify(fixtureRecords(RUNS_BASE, MIXED)[0])}\n{"ts":"broken"}\n`,
    );
    const broken = await runIn(root, ["report", "--bolt", "empty-bolt"]);
    expect(broken.code).toBe(5);
    expect(broken.stderr).toContain("model-runs.jsonl");
    expect(broken.stderr).toMatch(/\b2\b/);
  });

  it("an empty bolt prints an empty report with zero totals", async () => {
    const root = makeRunsRoot();
    const { code, report } = await reportJson(root, ["--bolt", "empty-bolt"]);
    expect(code).toBe(0);
    expect(report.by_stage).toEqual([]);
    expect(report.by_tier).toEqual([]);
    expect(report.by_model).toEqual([]);
    expect(report.usage_unknown).toEqual([]);
    expect(report.totals).toEqual({
      cost_usd: 0,
      input_tokens: 0,
      output_tokens: 0,
      price_unknown: 0,
      runs: 0,
    });
  });
});

// EN: Usage with cache members for records typed without them.
// RU: Расход с кэш-членами для записей, типизированных без них.
const cachedUsage = (
  input: number,
  output: number,
  creation: number,
  read: number,
): ReturnType<typeof makeRecord>["usage"] =>
  ({
    input_tokens: input,
    output_tokens: output,
    cache_creation_input_tokens: creation,
    cache_read_input_tokens: read,
  }) as unknown as ReturnType<typeof makeRecord>["usage"];

describe("report cache tokens (review round 1, D14)", () => {
  it("cost adds cache creation at 1.25 and cache read at 0.1 of the input price", () => {
    const record = makeRecord({
      model: "model-b",
      observed_model: "model-b",
      usage: cachedUsage(1_000_000, 1_000_000, 1_000_000, 1_000_000),
    });
    expect(priceOf(record, PRICES)).toBeCloseTo(3 + 3.75 + 0.3 + 15, 9);
  });

  it("a null cache figure counts zero in the cost", () => {
    const record = makeRecord({
      model: "model-b",
      observed_model: "model-b",
      usage: {
        input_tokens: 1_000_000,
        output_tokens: 1_000_000,
        cache_creation_input_tokens: null,
        cache_read_input_tokens: 2_000_000,
      } as unknown as ReturnType<typeof makeRecord>["usage"],
    });
    expect(priceOf(record, PRICES)).toBeCloseTo(3 + 0.6 + 15, 9);
  });

  it("report input tokens count input plus cache creation plus cache read", () => {
    const report = buildReport({
      records: [
        makeRecord({
          usage: cachedUsage(2, 325, 1278, 260708),
        }),
        makeRecord({ usage: { input_tokens: 10, output_tokens: 1 } }),
      ],
      prices: PRICES,
      signals: [],
    });
    expect(report.totals.input_tokens).toBe(2 + 1278 + 260708 + 10);
    expect(report.totals.output_tokens).toBe(326);
    expect(report.by_stage[0]?.input_tokens).toBe(2 + 1278 + 260708 + 10);
  });

  it("the rendered tables show the cache write and cache read columns", () => {
    const report = buildReport({
      records: [makeRecord({ usage: cachedUsage(2, 325, 1278, 260708) })],
      prices: PRICES,
      signals: [],
    });
    const stageRow = renderReport(report)
      .split("\n")
      .find((line) => line.includes("verify.implementer"));
    expect(stageRow).toMatch(/cache write 1278/);
    expect(stageRow).toMatch(/cache read 260708/);
  });
});

describe("report price lookup by model match (review round 1, D15)", () => {
  it("an observed id with a price wins over the assigned alias", () => {
    const record = makeRecord({
      model: "sonnet",
      observed_model: "claude-sonnet-5-5",
      usage: { input_tokens: 1_000_000, output_tokens: 0 },
    });
    expect(
      priceOf(record, {
        sonnet: { input: 1, output: 1 },
        "claude-sonnet-5-5": { input: 3, output: 15 },
      }),
    ).toBeCloseTo(3, 9);
  });

  it("the assigned alias prices a matching observed id without its own price", () => {
    const record = makeRecord({
      model: "sonnet",
      observed_model: "claude-sonnet-5-5",
      usage: { input_tokens: 1_000_000, output_tokens: 0 },
    });
    expect(priceOf(record, { sonnet: { input: 1, output: 1 } })).toBeCloseTo(
      1,
      9,
    );
  });

  it("the assigned model does not price a mismatching observed id", () => {
    const record = makeRecord({
      model: "opus",
      observed_model: "claude-sonnet-5-5",
      usage: { input_tokens: 1_000_000, output_tokens: 0 },
    });
    expect(priceOf(record, { opus: { input: 15, output: 75 } })).toBeNull();
  });
});

describe("report without a bolts directory (review round 1, D18)", () => {
  it("an intent report treats a missing bolts directory as no bolts", async () => {
    const root = makeRunsRoot();
    rmSync(join(root, "memory-bank", "bolts"), { recursive: true });
    const run = await runIn(root, [
      "report",
      "--intent",
      "demo-intent",
      "--json",
    ]);
    expect(run.code, run.stderr).toBe(0);
    const report = parseJson(run.stdout)["report"] as Report;
    expect(report.quality).toEqual([]);
    expect(report.totals.runs).toBe(1);
  });
});
