// EN: Helpers shared by the run record tests: fixture roots, record builders, a stub `orca` executable, ledger files.
// RU: Общие помощники тестов записей запусков: корни-фикстуры, построители записей, исполняемый заглушка `orca`, файлы журнала.
import fc from "fast-check";
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { createLedger } from "../../gate/ledger/ledger.js";
import { ingestRound } from "../../gate/ledger/test-helpers.js";
import { makeState } from "../../gate/loop/test-helpers.js";
import { makeTempDir } from "../../shared/test-helpers.js";
import { SPECSMD } from "../catalog/test-helpers.js";
import type { ProjectRules } from "../config/types.js";
import type { QualitySignals } from "../report/report.js";
import type { RunRecord } from "./types.js";

export {
  CATALOGUE_REL,
  PROJECT_REL,
  cleanupTempDirs,
  keysSortedDeep,
  makeTempDir,
  parseJson,
  patchIn,
  rejected,
  runIn,
  writeIn,
  readIn,
  type CliRun,
} from "../cli/test-helpers.js";
export { SPECSMD };

export const RUNS_FIXTURES = join(SPECSMD, "testdata", "models", "runs");
export const RUNS_BASE = join(RUNS_FIXTURES, "base");
export const TRANSCRIPTS = join(RUNS_FIXTURES, "transcripts");
export const transcriptPath = (name: string): string => join(TRANSCRIPTS, name);

// EN: Key order of one record line (decision D1).
// RU: Порядок ключей строки записи (решение D1).
export const RECORD_KEYS: readonly string[] = [
  "ts",
  "stage",
  "bolt",
  "intent",
  "client",
  "executor",
  "tier",
  "model",
  "observed_model",
  "effort",
  "complexity",
  "provenance",
  "notes",
  "outcome",
  "gate",
  "failure",
  "usage",
  "cost_usd",
];

// EN: Prices of the fixture project (USD per million tokens); `model-e` has none.
// RU: Цены проекта-фикстуры (USD за миллион токенов); у `model-e` цены нет.
export const PRICES: ProjectRules["prices"] = {
  "model-a": { input: 1, output: 5 },
  "model-b": { input: 3, output: 15 },
  "model-c": { input: 2, output: 10 },
  "model-d": { input: 15, output: 75 },
};

// EN: Copy of the fixture root of the run record tests in a temporary directory.
// RU: Копия корня-фикстуры тестов записей запусков во временном каталоге.
export function makeRunsRoot(): string {
  const root = makeTempDir("aidlc-runs-");
  cpSync(RUNS_BASE, root, { recursive: true });
  return root;
}

export const boltRunsRel = (bolt: string): string =>
  `memory-bank/bolts/${bolt}/model-runs.jsonl`;
export const intentRunsRel = (intent: string): string =>
  `memory-bank/intents/${intent}/model-runs.jsonl`;
export const boltRunsFile = (root: string, bolt: string): string =>
  join(root, boltRunsRel(bolt));
export const intentRunsFile = (root: string, intent: string): string =>
  join(root, intentRunsRel(intent));

// EN: Lines of a log file (a missing file gives an empty list); the file must end with a newline and hold no empty line.
// RU: Строки файла журнала (отсутствующий файл дает пустой список); файл должен оканчиваться переводом строки и не содержать пустых строк.
export function logLines(file: string): string[] {
  if (!existsSync(file)) {
    return [];
  }
  const text = readFileSync(file, "utf8");
  if (text === "") {
    return [];
  }
  if (!text.endsWith("\n")) {
    throw new Error(`${file} does not end with a newline`);
  }
  return text.slice(0, -1).split("\n");
}

export function logObjects(file: string): Record<string, unknown>[] {
  return logLines(file).map(
    (line) => JSON.parse(line) as Record<string, unknown>,
  );
}

// EN: Records of a fixture log read with plain JSON parsing, independent of the code under test.
// RU: Записи журнала-фикстуры, прочитанные обычным разбором JSON, независимо от тестируемого кода.
export function fixtureRecords(root: string, relative: string): RunRecord[] {
  return logLines(join(root, relative)).map(
    (line) => JSON.parse(line) as RunRecord,
  );
}

export const exists = (root: string, relative: string): boolean =>
  existsSync(join(root, relative));

// EN: A complete valid record; every field can be overridden.
// RU: Полная корректная запись; любое поле можно переопределить.
export function makeRecord(overrides: Partial<RunRecord> = {}): RunRecord {
  return {
    ts: "2026-10-05T14:00:00Z",
    stage: "verify.implementer",
    bolt: "demo-bolt",
    intent: null,
    client: "client-a",
    executor: "subagent",
    tier: "standard",
    model: "model-b",
    observed_model: "model-b",
    effort: "medium",
    complexity: { level: "medium", source: "defaulted" },
    provenance: { tier: "catalogue", effort: "tier_effort", model: "profile" },
    notes: [],
    outcome: "completed",
    gate: null,
    failure: null,
    usage: { input_tokens: 100, output_tokens: 20 },
    cost_usd: 0.0006,
    ...overrides,
  };
}

export const NO_USAGE = { input_tokens: null, output_tokens: null } as const;

const STAGE_KEYS = [
  "construction.tdd.plan",
  "master.route",
  "verify.edge-case-auditor",
  "verify.finding-refuter",
  "verify.functional-verifier",
  "verify.implementer",
  "verify.test-author",
];
const MODELS = ["model-a", "model-b", "model-c", "model-d", "model-e"];

const nullable = <T>(arb: fc.Arbitrary<T>): fc.Arbitrary<T | null> =>
  fc.option(arb, { nil: null });

// EN: Valid records: one target, a failure kind only with a failed outcome, usage known as a pair or unknown as a pair.
// RU: Корректные записи: одна цель, вид сбоя только при неудачном исходе, расход известен парой либо неизвестен парой.
export const runArb: fc.Arbitrary<RunRecord> = fc
  .record({
    ts: fc
      .date({
        min: new Date("2020-01-01T00:00:00Z"),
        max: new Date("2035-01-01T00:00:00Z"),
        noInvalidDate: true,
      })
      .map((date) => date.toISOString().replace(/\.\d{3}Z$/, "Z")),
    stage: fc.constantFrom(...STAGE_KEYS),
    target: fc.constantFrom(
      { bolt: "bolt-one", intent: null },
      { bolt: null, intent: "intent-one" },
    ),
    client: nullable(fc.constantFrom("client-a", "client-b")),
    executor: fc.constantFrom("orca", "subagent", "session"),
    tier: nullable(fc.constantFrom("fast", "standard", "deep")),
    model: nullable(fc.constantFrom(...MODELS)),
    observed_model: nullable(fc.constantFrom(...MODELS)),
    effort: nullable(fc.constantFrom("low", "medium", "high", "max")),
    complexity: nullable(
      fc.record({
        level: fc.constantFrom("low", "medium", "high"),
        source: fc.constantFrom("rubric", "override", "defaulted"),
      }),
    ),
    provenance: nullable(
      fc.record({
        tier: fc.constantFrom("catalogue", "project"),
        effort: fc.constantFrom("tier_effort", "personal"),
        model: fc.constantFrom("profile", "pin"),
      }),
    ),
    notes: fc.array(fc.string({ maxLength: 40 }), { maxLength: 3 }),
    outcome: fc.constantFrom("completed", "failed"),
    gate: nullable(fc.constantFrom("passed", "failed")),
    failure: nullable(fc.constantFrom("unknown-model", "other")),
    usage: nullable(
      fc.record({
        input_tokens: fc.integer({ min: 0, max: 5_000_000 }),
        output_tokens: fc.integer({ min: 0, max: 5_000_000 }),
      }),
    ),
    cost_usd: nullable(
      fc.integer({ min: 0, max: 10_000_000 }).map((n) => n / 10_000),
    ),
  })
  .map(({ target, usage, failure, outcome, ...rest }): RunRecord => {
    const record = {
      ...rest,
      ...target,
      outcome,
      failure: outcome === "failed" ? failure : null,
      usage: usage ?? NO_USAGE,
    };
    return record;
  });

// EN: Stub `orca` executable placed first on `PATH`; it records its arguments and prints a prepared answer.
// RU: Исполняемая заглушка `orca` в начале `PATH`; она запоминает аргументы и печатает заготовленный ответ.
export interface OrcaStub {
  readonly env: Readonly<Record<string, string>>;
  set(stdout: string, status?: number): void;
  calls(): string[];
}

export function installOrca(stdout: string, status = 0): OrcaStub {
  const dir = makeTempDir("aidlc-orca-");
  const script = join(dir, "orca");
  writeFileSync(
    script,
    [
      "#!/bin/sh",
      'dir="$(dirname "$0")"',
      'printf \'%s\\n\' "$*" >> "$dir/args.log"',
      'cat "$dir/out.txt"',
      'exit "$(cat "$dir/status.txt")"',
      "",
    ].join("\n"),
  );
  chmodSync(script, 0o755);
  const stub: OrcaStub = {
    // EN: `ORCA_CLI_COMMAND` names the stub, so the single binary resolver selects it on every platform.
    // RU: `ORCA_CLI_COMMAND` называет заглушку, поэтому единое разрешение программы выбирает ее на любой платформе.
    env: {
      PATH: `${dir}:${process.env["PATH"] ?? ""}`,
      ORCA_CLI_COMMAND: script,
    },
    set: (text, code = 0) => {
      writeFileSync(join(dir, "out.txt"), text);
      writeFileSync(join(dir, "status.txt"), String(code));
    },
    calls: () =>
      existsSync(join(dir, "args.log"))
        ? readFileSync(join(dir, "args.log"), "utf8").trim().split("\n")
        : [],
  };
  stub.set(stdout, status);
  return stub;
}

// EN: Worker answer of `orca orchestration worker-show --json` with usage under `result.worker`.
// RU: Ответ `orca orchestration worker-show --json` с расходом в `result.worker`.
export const workerShow = (usage: Record<string, unknown>): string =>
  `${JSON.stringify({ ok: true, result: { worker: { id: "w-1", usage } } })}\n`;

const GATE_NOW = "2026-10-14T10:00:00Z";

function gateReport(
  bolt: string,
  gate: "green" | "red",
  round: number,
  attempt: number,
  ok: boolean,
): Record<string, unknown> {
  return {
    schema: "aidlc-gate-report/v1",
    gate,
    bolt,
    round,
    attempt,
    created: GATE_NOW,
    ok,
    exit_code: ok ? 0 : gate === "green" ? 4 : 3,
    profile: "ts",
    steps: [],
    reviewed_tree: "b".repeat(40),
  };
}

// EN: Quality signals that `writeVerification` encodes.
// RU: Сигналы качества, закодированные в `writeVerification`.
export const expectedQuality = (bolt: string): QualitySignals => ({
  available: true,
  bolt,
  confirmed_findings: 2,
  escalations: 2,
  findings_by_status: { FIXED: 1, OPEN: 2 },
  gates: {
    green: { passed: 2, failed: 1 },
    red: { passed: 1, failed: 1 },
  },
  rounds: 2,
});

export const unavailableQuality = (bolt: string): QualitySignals => ({
  available: false,
  bolt,
  confirmed_findings: 0,
  escalations: 0,
  findings_by_status: {},
  gates: {
    green: { passed: 0, failed: 0 },
    red: { passed: 0, failed: 0 },
  },
  rounds: null,
});

// EN: Writes `verification/` of a bolt: state at round 2 with two escalations, five gate reports, a ledger of three findings.
// RU: Записывает `verification/` болта: состояние на раунде 2 с двумя эскалациями, пять отчетов ворот, журнал из трех замечаний.
export function writeVerification(root: string, bolt: string): void {
  const dir = join(root, "memory-bank", "bolts", bolt, "verification");
  mkdirSync(join(dir, "gates"), { recursive: true });
  const state = makeState({
    bolt,
    round: 2,
    history: [
      { at: GATE_NOW, event: "init", to: "planning" },
      { at: GATE_NOW, event: "escalate", detail: "budget" },
      { at: GATE_NOW, event: "resume" },
      { at: GATE_NOW, event: "escalate", detail: "oscillation" },
    ],
  });
  writeFileSync(join(dir, "state.json"), `${JSON.stringify(state, null, 2)}\n`);
  const ledger = ingestRound(createLedger(bolt), 1, {
    security: [
      {
        category: "sql-injection",
        title: "first finding",
        location: { file: "src/a.ts", symbol: "a", line_start: 1, line_end: 2 },
      },
      {
        category: "path-traversal",
        title: "second finding",
        location: { file: "src/b.ts", symbol: "b", line_start: 3, line_end: 4 },
      },
      {
        category: "dos-regex",
        title: "third finding",
        location: { file: "src/c.ts", symbol: "c", line_start: 5, line_end: 6 },
      },
    ],
  });
  const findings = ledger.findings.map((finding, index) => ({
    ...finding,
    status: index === 0 ? ("FIXED" as const) : ("OPEN" as const),
    verification: {
      ...finding.verification,
      status: index < 2 ? ("confirmed" as const) : ("unverified" as const),
    },
  }));
  writeFileSync(
    join(dir, "findings.json"),
    `${JSON.stringify({ ...ledger, findings }, null, 2)}\n`,
  );
  const gates: ["green" | "red", number, number, boolean][] = [
    ["green", 0, 1, true],
    ["green", 1, 1, false],
    ["green", 1, 2, true],
    ["red", 0, 1, false],
    ["red", 0, 2, true],
  ];
  for (const [gate, round, attempt, ok] of gates) {
    writeFileSync(
      join(dir, "gates", `${gate}-${String(round)}-${String(attempt)}.json`),
      `${JSON.stringify(gateReport(bolt, gate, round, attempt, ok), null, 2)}\n`,
    );
  }
}
