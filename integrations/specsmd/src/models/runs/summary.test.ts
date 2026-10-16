// EN: Tests of the model usage summary of `bolt.md`: table, markers, replacement and the `summary` command (bolt-model-summary).
// RU: Тесты сводки использования моделей в `bolt.md`: таблица, маркеры, замена и команда `summary` (bolt-model-summary).
import fc from "fast-check";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { listDir } from "../../shared/test-helpers.js";
import {
  SUMMARY_END,
  SUMMARY_START,
  applyModelSummary,
  renderModelSummary,
  writeBoltSummary,
} from "./summary.js";
import {
  NO_USAGE,
  PRICES,
  RUNS_BASE,
  boltRunsRel,
  cleanupTempDirs,
  fixtureRecords,
  makeRecord,
  makeRunsRoot,
  runArb,
  runIn,
  writeIn,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const HEADER =
  "| Stage | Executor | Tier | Model | Effort | Runs | Tokens | Cost |";
const SEPARATOR = /^\|(\s*:?-{3,}:?\s*\|){8}$/;
const NO_DELEGATIONS = "| no delegations | | | | | 0 | 0 | 0.0000 |";

// EN: Rows of the fixture bolt `mixed-bolt` with the fixture price table.
// RU: Строки фикстуры `mixed-bolt` с ценами фикстуры.
const MIXED_ROWS = [
  "| construction.tdd.plan | session | deep | model-d | high | 1 | 1100000 | 22.5000 |",
  "| master.route | session | fast | model-e | low | 1 | 35000 | unknown |",
  "| verify.edge-case-auditor | subagent | standard | - | - | 1 | unknown | unknown |",
  "| verify.finding-refuter | orca | deep | model-d | high | 1 | 24000 | 0.6000 |",
  "| verify.functional-verifier | subagent | deep | model-c | high | 1 | 60000 | 0.2000 |",
  "| verify.implementer | subagent | standard | model-b | medium | 2 | 620000 | 3.3000 |",
  "| verify.test-author | subagent | standard | model-b | medium | 1 | 250000 | 1.3500 |",
];

const MIXED_RUNS = "memory-bank/bolts/mixed-bolt/model-runs.jsonl";
const BODY = "## Bolt: sample\n\nBody text.\n";

// EN: Text between the markers of a body, without the surrounding line breaks.
// RU: Текст между маркерами тела без окружающих переводов строк.
function between(text: string): string {
  const start = text.indexOf(SUMMARY_START);
  const end = text.indexOf(SUMMARY_END);
  expect(start).toBeGreaterThanOrEqual(0);
  expect(end).toBeGreaterThan(start);
  return text.slice(start + SUMMARY_START.length, end).trim();
}

const count = (text: string, part: string): number =>
  text.split(part).length - 1;

describe("model usage summary", () => {
  it("summary table is placed between the markers", () => {
    expect(SUMMARY_START).toBe("<!-- aidlc-models:summary:start -->");
    expect(SUMMARY_END).toBe("<!-- aidlc-models:summary:end -->");
    const records = fixtureRecords(RUNS_BASE, MIXED_RUNS);
    const table = renderModelSummary(records, PRICES);
    const lines = table.split("\n");
    expect(lines[0]).toBe(HEADER);
    expect(lines[1]).toMatch(SEPARATOR);
    expect(lines.slice(2)).toEqual(MIXED_ROWS);

    const body = applyModelSummary(BODY, table);
    expect(body.startsWith(BODY)).toBe(true);
    expect(body).toContain("### Model Usage");
    expect(body.indexOf("### Model Usage")).toBeLessThan(
      body.indexOf(SUMMARY_START),
    );
    expect(between(body)).toBe(table);
    expect(count(body, SUMMARY_START)).toBe(1);
    expect(count(body, SUMMARY_END)).toBe(1);
  });

  it("uses the observed model, shows a missing value as a dash and groups equal rows", () => {
    const records = [
      makeRecord({
        stage: "verify.implementer",
        model: "model-b",
        observed_model: "model-a",
        usage: { input_tokens: 1_000_000, output_tokens: 0 },
      }),
      makeRecord({
        stage: "verify.implementer",
        model: "model-b",
        observed_model: "model-a",
        usage: { input_tokens: 2_000_000, output_tokens: 0 },
      }),
      makeRecord({
        stage: "verify.implementer",
        model: "model-b",
        observed_model: "model-a",
        usage: NO_USAGE,
        cost_usd: null,
      }),
      makeRecord({
        stage: "master.route",
        executor: "subagent",
        tier: null,
        model: null,
        observed_model: null,
        effort: null,
        usage: { input_tokens: 5, output_tokens: 5 },
      }),
    ];
    const rows = renderModelSummary(records, PRICES).split("\n").slice(2);
    expect(rows).toEqual([
      "| master.route | subagent | - | - | - | 1 | 10 | unknown |",
      "| verify.implementer | subagent | standard | model-a | medium | 3 | 3000000 | unknown |",
    ]);
  });

  it("sorts rows by stage and then by executor", () => {
    const rows = renderModelSummary(
      [
        makeRecord({ stage: "verify.test-author", executor: "subagent" }),
        makeRecord({ stage: "verify.implementer", executor: "session" }),
        makeRecord({ stage: "verify.implementer", executor: "orca" }),
      ],
      PRICES,
    )
      .split("\n")
      .slice(2)
      .map((row) =>
        row
          .split("|")
          .slice(1, 3)
          .map((cell) => cell.trim()),
      );
    expect(rows).toEqual([
      ["verify.implementer", "orca"],
      ["verify.implementer", "session"],
      ["verify.test-author", "subagent"],
    ]);
  });

  it("no records render a single no delegations row", () => {
    const table = renderModelSummary([], PRICES);
    const lines = table.split("\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe(HEADER);
    expect(lines[1]).toMatch(SEPARATOR);
    expect(lines[2]).toBe(NO_DELEGATIONS);
  });

  it("rendering twice replaces the summary", () => {
    const first = renderModelSummary(
      fixtureRecords(RUNS_BASE, MIXED_RUNS),
      PRICES,
    );
    const second = renderModelSummary([], PRICES);
    const once = applyModelSummary(BODY, first);
    const twice = applyModelSummary(once, second);
    expect(between(twice)).toBe(second);
    expect(twice).not.toContain("verify.implementer");
    expect(count(twice, SUMMARY_START)).toBe(1);
    expect(count(twice, SUMMARY_END)).toBe(1);
    expect(count(twice, "### Model Usage")).toBe(1);
    expect(applyModelSummary(twice, second)).toBe(twice);
  });

  it("replaces only the text between existing markers", () => {
    const before = `intro\n\n### Model Usage\n\n${SUMMARY_START}`;
    const after = `${SUMMARY_END}\n\nclosing text\n`;
    const body = `${before}\nSTALE TABLE\n${after}`;
    const table = renderModelSummary([], PRICES);
    const result = applyModelSummary(body, table);
    expect(result.startsWith(before)).toBe(true);
    expect(result.endsWith(after)).toBe(true);
    expect(between(result)).toBe(table);
    expect(result).not.toContain("STALE TABLE");
  });

  it("applying the summary twice equals applying it once and keeps the text outside the markers (property)", () => {
    const records = fixtureRecords(RUNS_BASE, MIXED_RUNS);
    const table = renderModelSummary(records, PRICES);
    const example = applyModelSummary(BODY, table);
    expect(applyModelSummary(example, table)).toBe(example);
    expect(example.startsWith(BODY)).toBe(true);

    const text = fc
      .string({ maxLength: 60 })
      .filter((value) => !value.includes("aidlc-models:summary"));
    const bodies = fc.oneof(
      text.map((plain) => ({ plain, before: null, after: null })),
      fc.tuple(text, text, text).map(([before, stale, after]) => ({
        plain: `${before}\n${SUMMARY_START}\n${stale}\n${SUMMARY_END}\n${after}`,
        before: `${before}\n${SUMMARY_START}`,
        after: `${SUMMARY_END}\n${after}`,
      })),
    );
    fc.assert(
      fc.property(fc.array(runArb, { maxLength: 6 }), bodies, (list, body) => {
        const rendered = renderModelSummary(list, PRICES);
        const once = applyModelSummary(body.plain, rendered);
        expect(applyModelSummary(once, rendered)).toBe(once);
        if (body.before === null) {
          expect(once.startsWith(body.plain)).toBe(true);
        } else {
          expect(once.startsWith(body.before)).toBe(true);
          expect(once.endsWith(body.after)).toBe(true);
        }
        expect(between(once)).toBe(rendered);
      }),
    );
  });
});

describe("summary command", () => {
  const BOLT_MD = (bolt: string): string => `memory-bank/bolts/${bolt}/bolt.md`;

  it("writes the table into bolt.md and keeps the frontmatter and the body", async () => {
    const root = makeRunsRoot();
    const file = join(root, BOLT_MD("mixed-bolt"));
    const original = readFileSync(file, "utf8");
    const run = await runIn(root, ["summary", "--bolt", "mixed-bolt"]);
    expect(run.code).toBe(0);
    const text = readFileSync(file, "utf8");
    const closing = original.indexOf("\n---\n", 4) + 5;
    expect(text.slice(0, closing)).toBe(original.slice(0, closing));
    expect(text.startsWith(original)).toBe(true);
    expect(between(text).split("\n").slice(2)).toEqual(MIXED_ROWS);
    expect(listDir(join(root, "memory-bank", "bolts", "mixed-bolt"))).toEqual([
      "bolt.md",
      "model-runs.jsonl",
    ]);
  });

  it("running the command again replaces the table after new records", async () => {
    const root = makeRunsRoot();
    const file = join(root, BOLT_MD("mixed-bolt"));
    expect((await runIn(root, ["summary", "--bolt", "mixed-bolt"])).code).toBe(
      0,
    );
    const first = readFileSync(file, "utf8");
    expect((await runIn(root, ["summary", "--bolt", "mixed-bolt"])).code).toBe(
      0,
    );
    expect(readFileSync(file, "utf8")).toBe(first);

    const log = readFileSync(join(root, MIXED_RUNS), "utf8");
    const extra = fixtureRecords(RUNS_BASE, MIXED_RUNS)[3];
    writeIn(root, MIXED_RUNS, `${log}${JSON.stringify(extra)}\n`);
    expect((await runIn(root, ["summary", "--bolt", "mixed-bolt"])).code).toBe(
      0,
    );
    const third = readFileSync(file, "utf8");
    expect(third).not.toBe(first);
    expect(count(third, SUMMARY_START)).toBe(1);
    expect(count(third, "### Model Usage")).toBe(1);
    expect(between(third)).toContain(
      "| verify.implementer | subagent | standard | model-b | medium | 3 | 740000 | 3.9000 |",
    );
  });

  it("a bolt without records gets the no delegations row", async () => {
    const root = makeRunsRoot();
    const run = await runIn(root, ["summary", "--bolt", "empty-bolt"]);
    expect(run.code).toBe(0);
    const text = readFileSync(join(root, BOLT_MD("empty-bolt")), "utf8");
    expect(between(text).split("\n")).toEqual([
      HEADER,
      between(text).split("\n")[1],
      NO_DELEGATIONS,
    ]);
    expect(between(text).split("\n")[1]).toMatch(SEPARATOR);
  });

  it("refuses a missing bolt with exit 5 and an invalid record line with exit 5", async () => {
    const root = makeRunsRoot();
    const missing = await runIn(root, ["summary", "--bolt", "ghost-bolt"]);
    expect(missing.code).toBe(5);
    writeIn(root, boltRunsRel("empty-bolt"), '{"ts":"broken"}\n');
    const broken = await runIn(root, ["summary", "--bolt", "empty-bolt"]);
    expect(broken.code).toBe(5);
    expect(broken.stderr).toContain("model-runs.jsonl");
    expect(
      readFileSync(join(root, BOLT_MD("empty-bolt")), "utf8"),
    ).not.toContain(SUMMARY_START);
  });

  it("writeBoltSummary rewrites only the body of the bolt file", async () => {
    const root = makeRunsRoot();
    const file = join(root, BOLT_MD("rec-bolt"));
    const original = readFileSync(file, "utf8");
    await writeBoltSummary(file, [makeRecord()], PRICES);
    const text = readFileSync(file, "utf8");
    expect(text.startsWith(original)).toBe(true);
    expect(between(text)).toBe(renderModelSummary([makeRecord()], PRICES));
  });
});

describe("summary cache tokens, cells and markers (review round 1, D14, D18)", () => {
  it("the Tokens column counts input, cache creation and cache read tokens and the output", () => {
    const record = makeRecord({
      usage: {
        input_tokens: 2,
        output_tokens: 325,
        cache_creation_input_tokens: 1278,
        cache_read_input_tokens: 260708,
      } as unknown as ReturnType<typeof makeRecord>["usage"],
    });
    const row = renderModelSummary([record], PRICES).split("\n")[2];
    expect(row).toContain(`| 1 | ${String(2 + 325 + 1278 + 260708)} |`);
  });

  it("a cell replaces CR and LF by a space and keeps one row per group", () => {
    const table = renderModelSummary(
      [
        makeRecord({ stage: "verify.x\ny" }),
        makeRecord({ stage: "verify.a\r\nb", client: "c\rd" }),
      ],
      PRICES,
    );
    const lines = table.split("\n");
    expect(lines).toHaveLength(4);
    expect(table).not.toContain("\r");
    expect(lines[2]).toMatch(/^\| verify\.a +b \|/);
    expect(lines[3]).toMatch(/^\| verify\.x y \|/);
  });

  const TABLE = renderModelSummary([makeRecord()], PRICES);
  function expectOneSection(body: string): void {
    const once = applyModelSummary(body, TABLE);
    expect(count(once, SUMMARY_START)).toBe(1);
    expect(count(once, SUMMARY_END)).toBe(1);
    expect(count(once, "### Model Usage")).toBe(1);
    expect(once.startsWith("Head\n\n")).toBe(true);
    expect(between(once)).toBe(TABLE);
    expect(applyModelSummary(once, TABLE)).toBe(once);
  }

  it("a start marker without an end marker gives exactly one section", () => {
    expectOneSection(
      `Head\n\n### Model Usage\n\n${SUMMARY_START}\nold table\n`,
    );
  });

  it("an end marker before the start marker gives exactly one section", () => {
    expectOneSection(
      `Head\n\n### Model Usage\n\n${SUMMARY_END}\nold table\n${SUMMARY_START}\n`,
    );
  });

  it("two pairs of markers give exactly one section", () => {
    expectOneSection(
      `Head\n\n### Model Usage\n\n${SUMMARY_START}\nold one\n${SUMMARY_END}\n\n### Model Usage\n\n${SUMMARY_START}\nold table\n${SUMMARY_END}\n`,
    );
  });

  it("a body with a lone start marker is repaired by the command and stays stable", async () => {
    const root = makeRunsRoot();
    const file = join(root, "memory-bank/bolts/mixed-bolt/bolt.md");
    writeFileSync(
      file,
      `${readFileSync(file, "utf8")}\n${SUMMARY_START}\nold table\n`,
    );
    for (let index = 0; index < 2; index += 1) {
      expect(
        (await runIn(root, ["summary", "--bolt", "mixed-bolt"])).code,
      ).toBe(0);
    }
    const text = readFileSync(file, "utf8");
    expect(count(text, SUMMARY_START)).toBe(1);
    expect(count(text, SUMMARY_END)).toBe(1);
    expect(count(text, "### Model Usage")).toBe(1);
  });
});
