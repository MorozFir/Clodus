// EN: Tests of `aidlc-models record`: one schema-valid line per delegation outcome, rejections, concurrency and Orca usage.
// RU: Тесты `aidlc-models record`: одна строка по схеме на итог делегации, отказы, параллельность и расход из Orca.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { checkSchema } from "../../gate/tests/test-helpers.js";
import { PACKAGE_ROOT } from "../../shared/test-helpers.js";
import { composeRecord, type AssignedFields } from "./assemble.js";
import { validateRunRecord } from "./log.js";
import {
  NO_USAGE,
  RECORD_KEYS,
  boltRunsFile,
  boltRunsRel,
  cleanupTempDirs,
  exists,
  installOrca,
  intentRunsFile,
  logLines,
  logObjects,
  makeRunsRoot,
  runIn,
  workerShow,
  writeIn,
} from "./test-helpers.js";

afterEach(cleanupTempDirs);

const BOLT = "rec-bolt";

// EN: Command line of `record` for the bolt `rec-bolt` and the stage `verify.implementer`.
// RU: Командная строка `record` для болта `rec-bolt` и стадии `verify.implementer`.
function rec(extra: readonly string[] = [], stage = "verify.implementer") {
  return [
    "record",
    "--bolt",
    BOLT,
    "--stage",
    stage,
    "--executor",
    "subagent",
    "--outcome",
    "completed",
    ...extra,
  ];
}

function loadSchema(): Record<string, unknown> {
  return JSON.parse(
    readFileSync(
      join(PACKAGE_ROOT, "src", "schema", "model-run.schema.json"),
      "utf8",
    ),
  ) as Record<string, unknown>;
}

const ASSIGNED = {
  client: "client-a",
  tier: "standard",
  model: "model-b",
  effort: "medium",
  complexity: { level: "medium", source: "defaulted" },
  provenance: { tier: "catalogue", effort: "tier_effort", model: "profile" },
};

describe("record command", () => {
  it("record appends one schema-valid line", async () => {
    const root = makeRunsRoot();
    const before = Date.now();
    const run = await runIn(
      root,
      rec([
        "--gate",
        "passed",
        "--input-tokens",
        "1200",
        "--output-tokens",
        "340",
        "--observed-model",
        "model-b",
        "--note",
        "first try",
      ]),
    );
    expect(run.code).toBe(0);
    expect(run.stderr).toBe("");
    const file = boltRunsFile(root, BOLT);
    const lines = logLines(file);
    expect(lines).toHaveLength(1);
    const line = JSON.parse(lines[0] ?? "") as Record<string, unknown>;
    expect(Object.keys(line)).toEqual(RECORD_KEYS);
    const { ts, cost_usd: cost, ...rest } = line;
    expect(String(ts)).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
    expect(Math.abs(Date.parse(String(ts)) - before)).toBeLessThan(120_000);
    expect(rest).toEqual({
      stage: "verify.implementer",
      bolt: BOLT,
      intent: null,
      ...ASSIGNED,
      executor: "subagent",
      observed_model: "model-b",
      notes: ["first try"],
      outcome: "completed",
      gate: "passed",
      failure: null,
      usage: { input_tokens: 1200, output_tokens: 340 },
    });
    expect(cost).toBeCloseTo(0.0087, 8);
    expect(validateRunRecord(line).ok).toBe(true);
    expect(checkSchema(loadSchema(), line)).toEqual([]);

    const second = await runIn(root, rec(["--outcome", "failed"]));
    expect(second.code).toBe(0);
    const again = logLines(file);
    expect(again).toHaveLength(2);
    expect(again[0]).toBe(lines[0]);
    expect(JSON.parse(again[1] ?? "")).toMatchObject({ outcome: "failed" });
  });

  it("writes to the log of an intent with a null bolt", async () => {
    const root = makeRunsRoot();
    const before = logLines(intentRunsFile(root, "demo-intent"));
    const run = await runIn(root, [
      "record",
      "--intent",
      "demo-intent",
      "--stage",
      "construction.tdd.plan",
      "--executor",
      "session",
      "--outcome",
      "completed",
    ]);
    expect(run.code).toBe(0);
    const lines = logLines(intentRunsFile(root, "demo-intent"));
    expect(lines).toHaveLength(before.length + 1);
    const line = JSON.parse(lines.at(-1) ?? "") as Record<string, unknown>;
    expect(line).toMatchObject({
      stage: "construction.tdd.plan",
      bolt: null,
      intent: "demo-intent",
      executor: "session",
      client: "client-a",
    });
    expect(validateRunRecord(line).ok).toBe(true);
    expect(exists(root, boltRunsRel(BOLT))).toBe(false);
  });

  it("record without usage writes null usage and null cost", async () => {
    const root = makeRunsRoot();
    const bare = await runIn(root, rec());
    expect(bare.code).toBe(0);
    const partial = await runIn(root, rec(["--input-tokens", "10"]));
    expect(partial.code).toBe(0);
    const [first, second] = logObjects(boltRunsFile(root, BOLT));
    expect(first?.["usage"]).toEqual(NO_USAGE);
    expect(first?.["cost_usd"]).toBeNull();
    expect(second?.["usage"]).toEqual({
      input_tokens: 10,
      output_tokens: null,
    });
    expect(second?.["cost_usd"]).toBeNull();
    expect(validateRunRecord(first).ok).toBe(true);
    expect(validateRunRecord(second).ok).toBe(true);
  });

  it("computes the cost from the price of the assigned model", async () => {
    const root = makeRunsRoot();
    const run = await runIn(
      root,
      rec(["--input-tokens", "500000", "--output-tokens", "100000"]),
    );
    expect(run.code).toBe(0);
    const [line] = logObjects(boltRunsFile(root, BOLT));
    expect(line?.["cost_usd"]).toBeCloseTo(3, 8);
  });

  it("observed model differing from the assigned one adds a note and sets the price", async () => {
    const root = makeRunsRoot();
    const run = await runIn(
      root,
      rec([
        "--observed-model",
        "model-c",
        "--input-tokens",
        "1000000",
        "--output-tokens",
        "100000",
      ]),
    );
    expect(run.code).toBe(0);
    const [line] = logObjects(boltRunsFile(root, BOLT));
    expect(line?.["model"]).toBe("model-b");
    expect(line?.["observed_model"]).toBe("model-c");
    expect(line?.["notes"]).toEqual([
      "model-mismatch: assigned model-b, observed model-c",
    ]);
    expect(line?.["cost_usd"]).toBeCloseTo(3, 8);
  });

  it("an unresolvable stage keeps the record with null assignment fields and a note", async () => {
    const root = makeRunsRoot();
    const run = await runIn(root, [
      ...rec([], "master.route"),
      "--client",
      "client-b",
    ]);
    expect(run.code).toBe(0);
    const [line] = logObjects(boltRunsFile(root, BOLT));
    expect(line).toMatchObject({
      stage: "master.route",
      tier: null,
      model: null,
      effort: null,
      complexity: null,
      provenance: null,
    });
    const notes = line?.["notes"] as string[];
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatch(/^unresolved: /);
    expect(notes[0]).toContain("no discovered models for client client-b");
    expect(validateRunRecord(line).ok).toBe(true);
  });

  it("record rejects prompt and secret-like fields", async () => {
    const root = makeRunsRoot();
    const file = boltRunsFile(root, BOLT);
    const cases: [string, Record<string, unknown>, string][] = [
      ["prompt", { prompt: "do the thing" }, "prompt"],
      ["upper-case prompt", { PROMPT: "do the thing" }, "PROMPT"],
      ["api key", { api_key: "k-123" }, "api_key"],
      ["secret", { client_secret: "s-123" }, "client_secret"],
      ["password", { password: "p" }, "password"],
      ["auth", { auth_header: "Bearer x" }, "auth_header"],
      [
        "nested prompt",
        { usage: { input_tokens: 1, output_tokens: 2, prompt: "text" } },
        "prompt",
      ],
      [
        "nested token",
        { usage: { input_tokens: 1, output_tokens: 2, session_token: "t" } },
        "session_token",
      ],
    ];
    for (const [name, body, key] of cases) {
      writeIn(root, "input.json", JSON.stringify(body));
      const run = await runIn(root, rec(["--input", "input.json"]));
      expect(run.code, name).toBe(5);
      expect(run.stderr, name).toMatch(
        new RegExp(
          `forbidden field [^:\\n]*${key}[^:\\n]*: run records hold metadata only`,
          "i",
        ),
      );
      expect(run.stderr, name).not.toContain("do the thing");
      expect(existsSync(file), name).toBe(false);
    }
    writeIn(root, "input.json", JSON.stringify({ colour: "red" }));
    const unknown = await runIn(root, rec(["--input", "input.json"]));
    expect(unknown.code).toBe(5);
    expect(existsSync(file)).toBe(false);
  });

  it("leaves the existing log unchanged when an input is rejected", async () => {
    const root = makeRunsRoot();
    const file = boltRunsFile(root, "mixed-bolt");
    const before = readFileSync(file, "utf8");
    writeIn(root, "input.json", JSON.stringify({ prompt: "text" }));
    const run = await runIn(root, [
      "record",
      "--bolt",
      "mixed-bolt",
      "--stage",
      "verify.implementer",
      "--executor",
      "subagent",
      "--outcome",
      "completed",
      "--input",
      "input.json",
    ]);
    expect(run.code).toBe(5);
    expect(readFileSync(file, "utf8")).toBe(before);
  });

  it("takes record fields from the input file and lets command line options win", async () => {
    const root = makeRunsRoot();
    writeIn(
      root,
      "input.json",
      JSON.stringify({
        usage: { input_tokens: 7, output_tokens: 3 },
        observed_model: "model-b",
        notes: ["from file"],
        gate: "passed",
      }),
    );
    const run = await runIn(
      root,
      rec(["--input", "input.json", "--input-tokens", "9", "--gate", "failed"]),
    );
    expect(run.code).toBe(0);
    const [line] = logObjects(boltRunsFile(root, BOLT));
    expect(line?.["usage"]).toEqual({ input_tokens: 9, output_tokens: 3 });
    expect(line?.["gate"]).toBe("failed");
    expect(line?.["observed_model"]).toBe("model-b");
    expect(line?.["notes"]).toEqual(["from file"]);
  });

  it("rejects bad targets, stage keys, token counts and option combinations with exit 5", async () => {
    const root = makeRunsRoot();
    const stage = ["--stage", "verify.implementer"];
    const tail = ["--executor", "subagent", "--outcome", "completed"];
    const cases: [string, string[]][] = [
      ["no target", ["record", ...stage, ...tail]],
      [
        "both targets",
        [
          "record",
          "--bolt",
          BOLT,
          "--intent",
          "demo-intent",
          ...stage,
          ...tail,
        ],
      ],
      ["missing bolt", ["record", "--bolt", "ghost-bolt", ...stage, ...tail]],
      [
        "missing intent",
        ["record", "--intent", "ghost-intent", ...stage, ...tail],
      ],
      [
        "bolt id as a path",
        ["record", "--bolt", "../rec-bolt", ...stage, ...tail],
      ],
      [
        "unknown stage",
        ["record", "--bolt", BOLT, "--stage", "verify.implementr", ...tail],
      ],
      ["negative tokens", rec(["--input-tokens=-1"])],
      ["fractional tokens", rec(["--output-tokens", "1.5"])],
      ["text tokens", rec(["--input-tokens", "many"])],
      ["failure without a failed outcome", rec(["--failure", "other"])],
    ];
    for (const [name, argv] of cases) {
      const run = await runIn(root, argv);
      expect(run.code, name).toBe(5);
    }
    expect(
      (
        await runIn(root, [
          "record",
          "--bolt",
          BOLT,
          "--stage",
          "verify.implementr",
          ...tail,
        ])
      ).stderr,
    ).toContain("close matches");
    expect(exists(root, boltRunsRel(BOLT))).toBe(false);
    expect(exists(root, "memory-bank/bolts/ghost-bolt")).toBe(false);
    expect(exists(root, "memory-bank/intents/ghost-intent")).toBe(false);
  });

  it("concurrent records leave complete lines", async () => {
    const root = makeRunsRoot();
    const file = boltRunsFile(root, BOLT);
    const call = (index: number) =>
      runIn(
        root,
        rec([
          "--note",
          `run-${String(index)}-${"y".repeat(150)}`,
          "--input-tokens",
          String(index),
          "--output-tokens",
          "1",
        ]),
      );
    const pair = await Promise.all([call(0), call(1)]);
    expect(pair.map((run) => run.code)).toEqual([0, 0]);
    expect(logLines(file)).toHaveLength(2);

    const batch = await Promise.all(
      Array.from({ length: 20 }, (_, index) => call(index + 2)),
    );
    expect(batch.map((run) => run.code)).toEqual(Array<number>(20).fill(0));
    const lines = logLines(file);
    expect(lines).toHaveLength(22);
    const seen = new Set<string>();
    for (const line of lines) {
      const parsed = JSON.parse(line) as { notes: string[] };
      expect(validateRunRecord(parsed).ok).toBe(true);
      seen.add(parsed.notes[0] ?? "");
    }
    expect(seen.size).toBe(22);
    for (let index = 0; index < 22; index += 1) {
      expect(seen.has(`run-${String(index)}-${"y".repeat(150)}`)).toBe(true);
    }
  });

  it("failed launch with unknown model records the failure kind", async () => {
    const root = makeRunsRoot();
    const run = await runIn(root, [
      "record",
      "--bolt",
      BOLT,
      "--stage",
      "verify.implementer",
      "--executor",
      "orca",
      "--outcome",
      "failed",
      "--failure",
      "unknown-model",
    ]);
    expect(run.code).toBe(0);
    const [line] = logObjects(boltRunsFile(root, BOLT));
    expect(line).toMatchObject({
      executor: "orca",
      outcome: "failed",
      failure: "unknown-model",
      usage: NO_USAGE,
    });
    expect(validateRunRecord(line).ok).toBe(true);
    expect(checkSchema(loadSchema(), line)).toEqual([]);
  });
});

describe("record command with Orca usage", () => {
  const orcaRec = (dispatch: string, extra: readonly string[] = []) => [
    "record",
    "--bolt",
    BOLT,
    "--stage",
    "verify.implementer",
    "--executor",
    "orca",
    "--outcome",
    "completed",
    "--orca-dispatch",
    dispatch,
    ...extra,
  ];

  it("record takes usage from orca worker-show", async () => {
    const root = makeRunsRoot();
    const orca = installOrca(
      workerShow({ input_tokens: 4321, output_tokens: 876, model: "model-c" }),
    );
    const run = await runIn(root, orcaRec("disp-1"), orca.env);
    expect(run.code).toBe(0);
    expect(orca.calls()).toEqual([
      "orchestration worker-show --dispatch disp-1 --json",
    ]);
    const [line] = logObjects(boltRunsFile(root, BOLT));
    expect(line?.["usage"]).toEqual({ input_tokens: 4321, output_tokens: 876 });
    expect(line?.["observed_model"]).toBe("model-c");
    expect(line?.["notes"]).toEqual([
      "model-mismatch: assigned model-b, observed model-c",
    ]);
    expect(line?.["cost_usd"]).toBeCloseTo(0.017402, 8);
    expect(validateRunRecord(line).ok).toBe(true);
  });

  it("reads the other documented usage locations and camel-case names", async () => {
    const root = makeRunsRoot();
    const orca = installOrca("");
    const answers = [
      { ok: true, result: { usage: { input_tokens: 11, output_tokens: 12 } } },
      {
        ok: true,
        result: { dispatch: { usage: { inputTokens: 13, outputTokens: 14 } } },
      },
    ];
    for (const answer of answers) {
      orca.set(JSON.stringify(answer));
      const run = await runIn(root, orcaRec("disp-2"), orca.env);
      expect(run.code).toBe(0);
    }
    const lines = logObjects(boltRunsFile(root, BOLT));
    expect(lines.map((line) => line["usage"])).toEqual([
      { input_tokens: 11, output_tokens: 12 },
      { input_tokens: 13, output_tokens: 14 },
    ]);
  });

  it("explicit token options win over the Orca figures", async () => {
    const root = makeRunsRoot();
    const orca = installOrca(
      workerShow({ input_tokens: 4321, output_tokens: 876 }),
    );
    const run = await runIn(
      root,
      orcaRec("disp-3", ["--input-tokens", "5"]),
      orca.env,
    );
    expect(run.code).toBe(0);
    const [line] = logObjects(boltRunsFile(root, BOLT));
    expect(line?.["usage"]).toEqual({ input_tokens: 5, output_tokens: 876 });
  });

  it("an Orca failure leaves usage null with a note and does not change the exit code", async () => {
    const root = makeRunsRoot();
    const orca = installOrca("worker not found\n", 1);
    const failing = await runIn(root, orcaRec("disp-4"), orca.env);
    expect(failing.code).toBe(0);
    orca.set("this is not json\n", 0);
    const garbage = await runIn(root, orcaRec("disp-5"), orca.env);
    expect(garbage.code).toBe(0);
    orca.set(JSON.stringify({ ok: true, result: { worker: { id: "w" } } }), 0);
    const empty = await runIn(root, orcaRec("disp-6"), orca.env);
    expect(empty.code).toBe(0);
    const missing = await runIn(root, orcaRec("disp-7"), {
      PATH: join(PACKAGE_ROOT, "no-such-directory"),
    });
    expect(missing.code).toBe(0);
    const lines = logObjects(boltRunsFile(root, BOLT));
    expect(lines).toHaveLength(4);
    for (const line of lines) {
      expect(line["usage"]).toEqual(NO_USAGE);
      expect(line["cost_usd"]).toBeNull();
      const notes = line["notes"] as string[];
      expect(
        notes.some((note) => note.startsWith("usage: orca worker-show")),
      ).toBe(true);
      expect(validateRunRecord(line).ok).toBe(true);
    }
  });
});

describe("record command cache tokens (review round 1, D14)", () => {
  it("record stores the cache token options in usage and omits them when absent", async () => {
    const root = makeRunsRoot();
    const withCache = await runIn(
      root,
      rec([
        "--input-tokens",
        "2",
        "--output-tokens",
        "325",
        "--cache-creation-tokens",
        "1278",
        "--cache-read-tokens",
        "260708",
      ]),
    );
    expect(withCache.code).toBe(0);
    const without = await runIn(
      root,
      rec(["--input-tokens", "2", "--output-tokens", "3"]),
    );
    expect(without.code).toBe(0);
    const lines = logObjects(boltRunsFile(root, BOLT));
    expect(lines.map((line) => line["usage"])).toEqual([
      {
        input_tokens: 2,
        output_tokens: 325,
        cache_creation_input_tokens: 1278,
        cache_read_input_tokens: 260708,
      },
      {
        input_tokens: 2,
        output_tokens: 3,
      },
    ]);
    expect(validateRunRecord(lines[0]).ok).toBe(true);
  });

  it("record rejects a negative or fractional cache token option with exit 5", async () => {
    const root = makeRunsRoot();
    for (const extra of [
      ["--cache-creation-tokens=-1"],
      ["--cache-read-tokens", "1.5"],
    ]) {
      expect((await runIn(root, rec(extra))).code, extra.join(" ")).toBe(5);
    }
    expect(exists(root, boltRunsRel(BOLT))).toBe(false);
  });

  it("record takes cache figures from the Orca usage object in both spellings", async () => {
    const root = makeRunsRoot();
    const orca = installOrca("");
    const answers = [
      {
        ok: true,
        result: {
          worker: {
            usage: {
              input_tokens: 1,
              output_tokens: 2,
              cache_creation_input_tokens: 30,
              cache_read_input_tokens: 400,
            },
          },
        },
      },
      {
        ok: true,
        result: {
          worker: {
            usage: {
              inputTokens: 1,
              outputTokens: 2,
              cacheCreationInputTokens: 30,
              cacheReadInputTokens: 400,
            },
          },
        },
      },
    ];
    for (const answer of answers) {
      orca.set(JSON.stringify(answer));
      const run = await runIn(
        root,
        [
          "record",
          "--bolt",
          BOLT,
          "--stage",
          "verify.implementer",
          "--executor",
          "orca",
          "--outcome",
          "completed",
          "--orca-dispatch",
          "disp-c",
        ],
        orca.env,
      );
      expect(run.code).toBe(0);
    }
    const lines = logObjects(boltRunsFile(root, BOLT));
    for (const line of lines) {
      expect(line["usage"]).toEqual({
        input_tokens: 1,
        output_tokens: 2,
        cache_creation_input_tokens: 30,
        cache_read_input_tokens: 400,
      });
    }
    expect(lines).toHaveLength(2);
  });
});

const ALIAS_ASSIGNED = (model: string): AssignedFields => ({
  client: "client-a",
  tier: "standard",
  model,
  effort: "medium",
  complexity: { level: "medium", source: "defaulted" },
  provenance: { tier: "catalogue", effort: "tier_effort", model: "profile" },
  notes: [],
});

const composeWith = (
  assignedModel: string,
  observedModel: string | null,
  prices: Record<string, { input: number; output: number }>,
  notes: readonly string[] = [],
) =>
  composeRecord({
    ts: "2026-10-05T14:00:00Z",
    stage: "verify.implementer",
    target: { bolt: BOLT },
    executor: "subagent",
    outcome: "completed",
    gate: null,
    failure: null,
    assigned: ALIAS_ASSIGNED(assignedModel),
    observedModel,
    usage: { input_tokens: 1_000_000, output_tokens: 1_000_000 },
    notes,
    prices,
  });

describe("model match and price lookup (review round 1, D15)", () => {
  it("an assigned alias that is a segment of the observed id is not a mismatch", () => {
    const record = composeWith("sonnet", "claude-sonnet-5-5", {
      "claude-sonnet-5-5": { input: 3, output: 15 },
    });
    expect(record["notes"]).toEqual([]);
    expect(record["cost_usd"]).toBeCloseTo(18, 9);
  });

  it("an assigned alias that is not a segment of the observed id is a mismatch", () => {
    const record = composeWith("opus", "claude-sonnet-5-5", {
      "claude-sonnet-5-5": { input: 3, output: 15 },
    });
    expect(record["notes"]).toEqual([
      "model-mismatch: assigned opus, observed claude-sonnet-5-5",
    ]);
  });

  it("the price of the assigned alias is used when the matching observed id has no price", () => {
    const record = composeWith("sonnet", "claude-sonnet-5-5", {
      sonnet: { input: 2, output: 10 },
    });
    expect(record["cost_usd"]).toBeCloseTo(12, 9);
  });
});

describe("clipped capture notes (review round 1, D18)", () => {
  it("a mismatch note over 200 characters is clipped and the record stays valid", () => {
    const observed = `claude-${"x".repeat(190)}`;
    const record = composeWith("model-b", observed, {});
    const notes = record["notes"] as string[];
    expect(notes).toHaveLength(1);
    expect(Array.from(notes[0] ?? "").length).toBeLessThanOrEqual(200);
    expect(notes[0]?.startsWith("model-mismatch: assigned model-b")).toBe(true);
    expect(validateRunRecord(record).ok).toBe(true);
  });
});
