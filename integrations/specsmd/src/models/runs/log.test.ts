// EN: Tests of the run record log: validation, serialization, append, read and the 4 KiB line limit (run-record-log).
// RU: Тесты журнала записей запусков: проверка, сериализация, добавление, чтение и предел строки 4 КиБ (run-record-log).
import fc from "fast-check";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ModelConfigError } from "../config/errors.js";
import {
  appendRunRecord,
  readRunRecords,
  runsFileFor,
  serializeRunRecord,
  validateRunRecord,
} from "./log.js";
import {
  NO_USAGE,
  RECORD_KEYS,
  cleanupTempDirs,
  makeRecord,
  makeTempDir,
  rejected,
  runArb,
} from "./test-helpers.js";
import { MAX_LINE_BYTES, RUNS_FILE, RUN_SCHEMA } from "./types.js";

afterEach(cleanupTempDirs);

const lineBytes = (record: ReturnType<typeof makeRecord>): number =>
  Buffer.byteLength(serializeRunRecord(record), "utf8");

// EN: A valid record whose line is exactly `bytes` long (notes of at most 200 characters carry the padding).
// RU: Корректная запись, строка которой занимает ровно `bytes` байт (заполнение держат примечания до 200 символов).
function recordOfSize(bytes: number): ReturnType<typeof makeRecord> {
  const notes: string[] = [];
  for (;;) {
    const size = lineBytes(makeRecord({ notes: [...notes, ""] }));
    const room = bytes - size;
    if (room < 0) {
      throw new Error("the base record is larger than the requested size");
    }
    if (room > 200) {
      notes.push("x".repeat(200));
    } else {
      notes.push("x".repeat(room));
      return makeRecord({ notes });
    }
  }
}

function logFile(): string {
  return join(makeTempDir("aidlc-log-"), RUNS_FILE);
}

describe("record schema constants", () => {
  it("names the schema, the file and the line limit", () => {
    expect(RUN_SCHEMA).toBe("aidlc-model-run/v1");
    expect(RUNS_FILE).toBe("model-runs.jsonl");
    expect(MAX_LINE_BYTES).toBe(4096);
    expect(serializeRunRecord(makeRecord()).length).toBeGreaterThan(0);
  });
});

describe("validateRunRecord", () => {
  it("accepts complete records and returns them unchanged", () => {
    const records = [
      makeRecord(),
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
        notes: ["unresolved: no discovered models"],
        usage: { input_tokens: 5, output_tokens: null },
      }),
    ];
    for (const record of records) {
      const result = validateRunRecord(structuredClone(record));
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value).toEqual(record);
      }
    }
  });

  it("rejects records that break the field rules and names the path", () => {
    const base = makeRecord();
    const drop = (key: string): Record<string, unknown> => {
      const copy: Record<string, unknown> = { ...base };
      Reflect.deleteProperty(copy, key);
      return copy;
    };
    const cases: [string, unknown, string][] = [
      ["ts without Z", { ...base, ts: "2026-10-05 14:00:00" }, "ts"],
      [
        "ts with milliseconds",
        { ...base, ts: "2026-10-05T14:00:00.123Z" },
        "ts",
      ],
      ["empty stage", { ...base, stage: "" }, "stage"],
      ["both targets", { ...base, intent: "demo-intent" }, "intent"],
      ["no target", { ...base, bolt: null }, "bolt"],
      ["executor", { ...base, executor: "robot" }, "executor"],
      ["tier", { ...base, tier: "ultra" }, "tier"],
      ["effort", { ...base, effort: "extreme" }, "effort"],
      ["model id", { ...base, model: "bad model" }, "model"],
      [
        "observed model id",
        { ...base, observed_model: "a;b" },
        "observed_model",
      ],
      [
        "complexity level",
        { ...base, complexity: { level: "huge", source: "rubric" } },
        "complexity",
      ],
      [
        "provenance field",
        { ...base, provenance: { tier: "catalogue", effort: "tier_effort" } },
        "provenance",
      ],
      [
        "too many notes",
        { ...base, notes: Array.from({ length: 21 }, () => "n") },
        "notes",
      ],
      ["long note", { ...base, notes: ["x".repeat(201)] }, "notes"],
      ["note type", { ...base, notes: [1] }, "notes"],
      ["outcome", { ...base, outcome: "done" }, "outcome"],
      ["gate", { ...base, gate: "maybe" }, "gate"],
      [
        "failure kind",
        { ...base, outcome: "failed", failure: "weird" },
        "failure",
      ],
      [
        "failure with a completed outcome",
        { ...base, failure: "other" },
        "failure",
      ],
      [
        "negative tokens",
        { ...base, usage: { input_tokens: -1, output_tokens: 1 } },
        "input_tokens",
      ],
      [
        "fractional tokens",
        { ...base, usage: { input_tokens: 1, output_tokens: 1.5 } },
        "output_tokens",
      ],
      [
        "string tokens",
        { ...base, usage: { input_tokens: "1", output_tokens: 1 } },
        "input_tokens",
      ],
      ["missing usage", drop("usage"), "usage"],
      [
        "extra usage key",
        { ...base, usage: { input_tokens: 1, output_tokens: 1, total: 2 } },
        "usage",
      ],
      ["negative cost", { ...base, cost_usd: -0.1 }, "cost_usd"],
      ["missing notes", drop("notes"), "notes"],
      ["unknown key", { ...base, extra: 1 }, "extra"],
      ["not an object", "text", ""],
      ["array", [], ""],
    ];
    for (const [name, candidate, fragment] of cases) {
      const result = validateRunRecord(candidate);
      expect(result.ok, name).toBe(false);
      if (!result.ok) {
        expect(result.issues.length, name).toBeGreaterThan(0);
        expect(
          result.issues.some((issue) => issue.path.includes(fragment)),
          `${name}: ${JSON.stringify(result.issues)}`,
        ).toBe(true);
      }
    }
  });

  it("flags prompt and secret-like keys as forbidden at any depth", () => {
    const base = makeRecord();
    const cases: [string, unknown, string][] = [
      ["prompt", { ...base, prompt: "text" }, "prompt"],
      ["upper-case prompt", { ...base, PROMPT: "text" }, "PROMPT"],
      ["api key", { ...base, api_key: "k" }, "api_key"],
      ["password", { ...base, password: "p" }, "password"],
      ["secret", { ...base, client_secret: "s" }, "client_secret"],
      ["credential", { ...base, credentials: "c" }, "credentials"],
      ["auth", { ...base, auth_header: "a" }, "auth_header"],
      ["token", { ...base, token: "t" }, "token"],
      [
        "nested prompt",
        { ...base, usage: { input_tokens: 1, output_tokens: 1, prompt: "x" } },
        "prompt",
      ],
      [
        "nested token",
        {
          ...base,
          usage: { input_tokens: 1, output_tokens: 1, session_token: "x" },
        },
        "session_token",
      ],
    ];
    for (const [name, candidate, key] of cases) {
      const result = validateRunRecord(candidate);
      expect(result.ok, name).toBe(false);
      if (!result.ok) {
        const message = result.issues.map((issue) => issue.message).join("\n");
        const paths = result.issues.map((issue) => issue.path).join("\n");
        expect(message, name).toContain("run records hold metadata only");
        expect(message + paths, name).toContain("forbidden field");
        expect(message + paths, name).toContain(key);
      }
    }
  });
});

describe("serializeRunRecord", () => {
  it("writes one compact line with the fixed key order and a trailing newline", () => {
    const record = makeRecord();
    const shuffled = Object.fromEntries(
      [...RECORD_KEYS]
        .reverse()
        .map((key) => [
          key,
          (record as unknown as Record<string, unknown>)[key],
        ]),
    ) as unknown as typeof record;
    const expected =
      '{"ts":"2026-10-05T14:00:00Z","stage":"verify.implementer","bolt":"demo-bolt","intent":null,"client":"client-a","executor":"subagent","tier":"standard","model":"model-b","observed_model":"model-b","effort":"medium","complexity":{"level":"medium","source":"defaulted"},"provenance":{"tier":"catalogue","effort":"tier_effort","model":"profile"},"notes":[],"outcome":"completed","gate":null,"failure":null,"usage":{"input_tokens":100,"output_tokens":20},"cost_usd":0.0006}\n';
    expect(serializeRunRecord(record)).toBe(expected);
    expect(serializeRunRecord(shuffled)).toBe(expected);
    expect(expected.indexOf("\n")).toBe(expected.length - 1);
  });

  it("keeps non-ASCII text on one line", () => {
    const line = serializeRunRecord(
      makeRecord({ notes: ["сводка\nвторая строка"] }),
    );
    expect(line.endsWith("\n")).toBe(true);
    expect(line.slice(0, -1)).not.toContain("\n");
    const parsed = JSON.parse(line) as { notes: string[] };
    expect(parsed.notes).toEqual(["сводка\nвторая строка"]);
  });

  it("round-trips any valid record through the validator (property)", () => {
    const example = makeRecord();
    const checked = validateRunRecord(JSON.parse(serializeRunRecord(example)));
    expect(checked.ok).toBe(true);
    if (checked.ok) {
      expect(checked.value).toEqual(example);
    }
    fc.assert(
      fc.property(runArb, (record) => {
        const result = validateRunRecord(
          JSON.parse(serializeRunRecord(record)),
        );
        expect(result.ok).toBe(true);
        if (result.ok) {
          expect(result.value).toEqual(record);
        }
      }),
    );
  });
});

describe("appendRunRecord", () => {
  it("appends complete lines and keeps the earlier ones", async () => {
    const file = logFile();
    const first = makeRecord({ notes: ["first"] });
    const second = makeRecord({
      ts: "2026-10-05T14:01:00Z",
      notes: ["second"],
    });
    expect(await appendRunRecord(file, first)).toEqual(first);
    expect(await appendRunRecord(file, second)).toEqual(second);
    expect(readFileSync(file, "utf8")).toBe(
      serializeRunRecord(first) + serializeRunRecord(second),
    );
  });

  it("rejects an invalid candidate with exit code 5 and writes nothing", async () => {
    const file = logFile();
    const error = await rejected(() =>
      appendRunRecord(file, { ...makeRecord(), prompt: "text" }),
    );
    expect(error).toBeInstanceOf(ModelConfigError);
    expect((error as ModelConfigError).exitCode).toBe(5);
    expect((error as ModelConfigError).message).toContain("forbidden field");
    expect(existsSync(file)).toBe(false);
  });

  it("does not create the directory of the file", async () => {
    const dir = join(makeTempDir("aidlc-log-"), "missing", "bolt");
    const error = await rejected(() =>
      appendRunRecord(join(dir, RUNS_FILE), makeRecord()),
    );
    expect(error).toBeInstanceOf(ModelConfigError);
    expect(existsSync(dir)).toBe(false);
  });

  it("refuses a symbolic link at the file and leaves its target unchanged", async () => {
    const dir = makeTempDir("aidlc-log-");
    const target = join(dir, "target.txt");
    writeFileSync(target, "keep\n");
    const file = join(dir, RUNS_FILE);
    symlinkSync(target, file);
    const error = await rejected(() => appendRunRecord(file, makeRecord()));
    expect(error).toBeInstanceOf(ModelConfigError);
    expect(readFileSync(target, "utf8")).toBe("keep\n");
  });

  it("refuses a symbolic link at the directory of the file", async () => {
    const dir = makeTempDir("aidlc-log-");
    const real = join(dir, "real");
    mkdirSync(real);
    const link = join(dir, "link");
    symlinkSync(real, link);
    const error = await rejected(() =>
      appendRunRecord(join(link, RUNS_FILE), makeRecord()),
    );
    expect(error).toBeInstanceOf(ModelConfigError);
    expect(existsSync(join(real, RUNS_FILE))).toBe(false);
  });
});

describe("line limit", () => {
  it("line over 4 KiB is rejected", async () => {
    const file = logFile();
    const atLimit = recordOfSize(MAX_LINE_BYTES);
    expect(lineBytes(atLimit)).toBe(4096);
    expect(await appendRunRecord(file, atLimit)).toEqual(atLimit);
    expect(statSync(file).size).toBe(4096);

    const lastIndex = atLimit.notes.length - 1;
    const over = makeRecord({
      notes: atLimit.notes.map((note, index) =>
        index === lastIndex ? `${note}x` : note,
      ),
    });
    expect(lineBytes(over)).toBe(4097);
    const error = await rejected(() => appendRunRecord(file, over));
    expect(error).toBeInstanceOf(ModelConfigError);
    expect((error as ModelConfigError).exitCode).toBe(5);
    expect((error as ModelConfigError).message).toContain("4097");
    expect(statSync(file).size).toBe(4096);
  });

  it("counts bytes, not characters, against the limit", async () => {
    const file = logFile();
    const wide = makeRecord({
      notes: Array.from({ length: 12 }, () => "я".repeat(200)),
    });
    expect(lineBytes(wide)).toBeGreaterThan(MAX_LINE_BYTES);
    const error = await rejected(() => appendRunRecord(file, wide));
    expect(error).toBeInstanceOf(ModelConfigError);
    expect((error as ModelConfigError).exitCode).toBe(5);
    expect(existsSync(file)).toBe(false);
  });
});

describe("readRunRecords", () => {
  it("reads every record in file order", async () => {
    const file = logFile();
    const records = [
      makeRecord({ notes: ["a"] }),
      makeRecord({ ts: "2026-10-05T14:01:00Z", notes: ["b"] }),
    ];
    writeFileSync(file, records.map(serializeRunRecord).join(""));
    expect(await readRunRecords(file)).toEqual(records);
  });

  it("returns an empty list for a missing file", async () => {
    const file = logFile();
    expect(await readRunRecords(file)).toEqual([]);
  });

  it("names the file and the line of an invalid line", async () => {
    const file = logFile();
    writeFileSync(
      file,
      `${serializeRunRecord(makeRecord())}{"ts":"broken"}\n${serializeRunRecord(makeRecord())}`,
    );
    const error = await rejected(() => readRunRecords(file));
    expect(error).toBeInstanceOf(ModelConfigError);
    expect((error as ModelConfigError).exitCode).toBe(5);
    expect((error as ModelConfigError).message).toContain(file);
    expect((error as ModelConfigError).message).toMatch(/\b2\b/);
  });

  it("rejects a line that is not JSON", async () => {
    const file = logFile();
    writeFileSync(file, "not json\n");
    const error = await rejected(() => readRunRecords(file));
    expect(error).toBeInstanceOf(ModelConfigError);
    expect((error as ModelConfigError).message).toContain(file);
  });
});

describe("runsFileFor", () => {
  it("places the log below the bolt or the intent", () => {
    expect(runsFileFor("/repo", { bolt: "alpha-bolt" })).toBe(
      join("/repo", "memory-bank", "bolts", "alpha-bolt", "model-runs.jsonl"),
    );
    expect(runsFileFor("/repo", { intent: "demo-intent" })).toBe(
      join(
        "/repo",
        "memory-bank",
        "intents",
        "demo-intent",
        "model-runs.jsonl",
      ),
    );
  });
});

describe("run log cache tokens and blank lines (review round 1, D14, D18)", () => {
  it("a record with cache token members in usage is valid and is kept by append and read", async () => {
    const usage = {
      input_tokens: 2,
      output_tokens: 325,
      cache_creation_input_tokens: 1278,
      cache_read_input_tokens: 260708,
    };
    const record = makeRecord({ usage });
    expect(validateRunRecord(record).ok).toBe(true);
    const file = logFile();
    await appendRunRecord(file, record);
    const [read] = await readRunRecords(file);
    expect(read?.usage).toEqual(usage);
  });

  it("append after a file without a final newline starts a new line", async () => {
    const file = logFile();
    const first = makeRecord({ notes: ["first"] });
    const second = makeRecord({ notes: ["second"] });
    writeFileSync(file, serializeRunRecord(first).slice(0, -1));
    await appendRunRecord(file, second);
    const text = readFileSync(file, "utf8");
    expect(text).toBe(
      `${serializeRunRecord(first).slice(0, -1)}\n${serializeRunRecord(second)}`,
    );
    const read = await readRunRecords(file).then(
      (records) => records,
      (error: unknown) => error,
    );
    expect(read).toEqual([first, second]);
  });

  it("read skips blank lines", async () => {
    const file = logFile();
    const first = makeRecord({ notes: ["first"] });
    const second = makeRecord({ notes: ["second"] });
    writeFileSync(
      file,
      `\n${serializeRunRecord(first)}\n\n${serializeRunRecord(second)}\n`,
    );
    const read = await readRunRecords(file).then(
      (records) => records,
      (error: unknown) => error,
    );
    expect(read).toEqual([first, second]);
  });
});
