// EN: Helpers shared by the tests of the loop control only; excluded from the build and from coverage.
// RU: Вспомогательные функции только для тестов управления циклом; исключены из сборки и покрытия.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import fc from "fast-check";
import { stringify } from "yaml";
import { runCli } from "../../shared/cli.js";
import {
  gitSync,
  makeRepo,
  PACKAGE_ROOT,
  SELECTION_BLOCK,
  writeFiles,
} from "../../shared/test-helpers.js";
import { makeFinding, makeVerdict } from "../ledger/test-helpers.js";
import type {
  FindingBody,
  Ledger,
  LedgerFinding,
  Role,
  Verdict,
  VerdictValue,
} from "../ledger/types.js";
import {
  FINDINGS_SCHEMA,
  LEDGER_SCHEMA,
  ORIGINS,
  SEVERITIES,
  STATUSES,
  VERIFICATION_STATUSES,
} from "../ledger/types.js";
import {
  parseVerificationConfig,
  resolveEffectiveConfig,
} from "../tests/config.js";
import {
  makeEffective,
  vitestJson,
  type FakeTest,
} from "../tests/test-helpers.js";
import type { EffectiveConfig } from "../tests/types.js";
import { openConflicts } from "./conflicts.js";
import { workSets, type DecisionResult } from "./decide.js";
import { createGateCli } from "./gate-cli.js";
import { boltPaths, type BoltPaths } from "./paths.js";
import { createState } from "./state.js";
import {
  LOOP_STATE_SCHEMA,
  type ConflictsFile,
  type LoopState,
} from "./types.js";

export const NOW = "2026-10-05T14:00:00Z";
export const NODE = process.execPath;
export const BOLT = "demo-bolt";

export function makeConfig(
  overrides: Partial<EffectiveConfig> = {},
): EffectiveConfig {
  return makeEffective(overrides);
}

/**
 * EN: A complete state in the given phase; every field can be overridden.
 * RU: Полное состояние в заданной фазе; любое поле можно переопределить.
 */
export function makeState(overrides: Partial<LoopState> = {}): LoopState {
  return {
    ...createState({
      bolt: BOLT,
      baseCommit: "a".repeat(40),
      config: makeConfig(),
      now: NOW,
    }),
    schema: LOOP_STATE_SCHEMA,
    ...overrides,
  };
}

export interface GateRun {
  code: number;
  stdout: string;
  stderr: string;
  // EN: Parsed `aidlc-gate-result/v1` when the run used `--json`.
  // RU: Разобранный `aidlc-gate-result/v1`, если запуск шел с `--json`.
  json: Record<string, unknown>;
}

export const FAKE_TEST_TOOL = `import { copyFileSync, readFileSync } from "node:fs";
copyFileSync("tools/state/report.json", process.argv[2]);
process.exit(Number(readFileSync("tools/state/exit", "utf8")));
`;

export const TEST_FILE = "src/x.test.ts";
export const PROD_FILE = "src/x.ts";
export const T_ONE = `${TEST_FILE}::splits by heading`;
export const T_TWO = `${TEST_FILE}::joins parts`;
export const REPRO = `${TEST_FILE}::repro for finding`;

export function testSource(names: readonly string[]): string {
  return names
    .map((name) => `it("${name}", () => {\n  expect(1).toBe(1);\n});\n`)
    .join("\n");
}

export interface ProjectOptions {
  boltType?: string;
  loop?: Record<string, number>;
  checkpoints?: { implement: "auto" | "human" };
  clock?: () => Date;
}

export class Project {
  readonly root: string;
  readonly paths: BoltPaths;
  private tick = 0;

  constructor(readonly options: ProjectOptions = {}) {
    const config = {
      schema: "aidlc-verification/v1",
      default_profile: "ts",
      profiles: {
        ts: {
          detect: ["package.json"],
          production_globs: ["src/**/*.ts"],
          test_globs: ["**/*.test.ts", "testdata/**"],
          commands: {
            build: null,
            typecheck: null,
            lint: null,
            test: [NODE, "tools/fake-test.mjs", "{out}"],
            test_selected: null,
            coverage: null,
            mutation: null,
          },
          report_format: "vitest-json",
          coverage_format: "lcov",
          sentinel: "NotImplementedError",
        },
      },
      thresholds: { stability_runs: 1 },
      mutation: { mode: "off" },
      loop: options.loop ?? {},
      checkpoints: options.checkpoints ?? { implement: "auto" },
      exclusions: [{ id: "dos-volume", role: "security", category: "^dos" }],
    };
    this.root = makeRepo({
      "package.json": '{"name":"fixture"}\n',
      "tools/fake-test.mjs": FAKE_TEST_TOOL,
      "memory-bank/verification.yaml": stringify(config),
      [`memory-bank/bolts/${BOLT}/bolt.md`]: `---\nid: ${BOLT}\nstatus: in-progress\ntype: ${options.boltType ?? "tdd-verified-construction-bolt"}\n${SELECTION_BLOCK}---\n\n# Bolt\n`,
      [PROD_FILE]: "export const x = 1;\nexport const y = 2;\n",
      ".gitignore": "tools/state/\n",
    });
    this.paths = boltPaths(this.root, BOLT);
    this.setTests([], 0);
  }

  /** EN: Stepping clock: every call adds one second. RU: Шагающие часы: каждый вызов добавляет секунду. */
  clock = (): Date => {
    this.tick += 1;
    return new Date(Date.parse(NOW) + this.tick * 1000);
  };

  async run(...argv: string[]): Promise<GateRun> {
    let stdout = "";
    let stderr = "";
    const code = await runCli(
      createGateCli({ now: this.options.clock ?? this.clock }),
      [...argv, "--json"],
      {
        stdout: (text) => {
          stdout += text;
        },
        stderr: (text) => {
          stderr += text;
        },
        env: { AIDLC_GATE_LOCK_TIMEOUT_MS: "400" },
        cwd: this.root,
      },
    );
    const last = stdout
      .trim()
      .split("\n")
      .filter((line) => line !== "")
      .at(-1);
    return {
      code,
      stdout,
      stderr,
      json:
        last === undefined ? {} : (JSON.parse(last) as Record<string, unknown>),
    };
  }

  /** EN: Same without `--json`. RU: То же без `--json`. */
  async runPlain(...argv: string[]): Promise<GateRun> {
    let stdout = "";
    let stderr = "";
    const code = await runCli(createGateCli({ now: this.clock }), argv, {
      stdout: (text) => {
        stdout += text;
      },
      stderr: (text) => {
        stderr += text;
      },
      env: {},
      cwd: this.root,
    });
    return { code, stdout, stderr, json: {} };
  }

  write(files: Record<string, string>): void {
    writeFiles(this.root, files);
  }

  read(path: string): string {
    return readFileSync(join(this.root, path), "utf8");
  }

  readJson(path: string): Record<string, unknown> {
    return JSON.parse(this.read(path)) as Record<string, unknown>;
  }

  exists(path: string): boolean {
    return existsSync(join(this.root, path));
  }

  git(...args: string[]): string {
    return gitSync(this.root, ...args);
  }

  commitAll(message = "work"): void {
    this.git("add", "-A");
    this.git("commit", "-q", "-m", message);
  }

  rel(path: string): string {
    return path.startsWith(this.root) ? path.slice(this.root.length + 1) : path;
  }

  state(): LoopState {
    return JSON.parse(readFileSync(this.paths.statePath, "utf8")) as LoopState;
  }

  patchState(change: (state: LoopState) => void): void {
    const state = this.state();
    change(state);
    mkdirSync(dirname(this.paths.statePath), { recursive: true });
    writeFileSync(this.paths.statePath, `${JSON.stringify(state, null, 2)}\n`);
  }

  /**
   * EN: What the fake test command reports for every call until changed.
   * RU: Что сообщает поддельная команда тестов при каждом вызове, пока значение не изменено.
   */
  setTests(tests: readonly FakeTest[], exit: number): void {
    mkdirSync(join(this.root, "tools/state"), { recursive: true });
    writeFileSync(
      join(this.root, "tools/state/report.json"),
      vitestJson(this.root, tests),
    );
    writeFileSync(join(this.root, "tools/state/exit"), String(exit));
  }

  /** EN: Test file with the given tests (locked by the gate). RU: Файл тестов с заданными тестами (блокируется воротами). */
  writeTests(names: readonly string[]): void {
    this.write({ [TEST_FILE]: testSource(names) });
  }

  writePlan(body: string): void {
    this.write({
      [this.rel(this.paths.testPlanPath)]:
        `# Test plan\n\n\`\`\`yaml aidlc-traceability\nschema: aidlc-traceability/v1\n${body}\n\`\`\`\n`,
    });
  }

  /** EN: Brings a new project to a passing red gate and an epoch 1 lock, ready for CP-B. RU: Доводит новый проект до пройденных красных ворот и блокировки эпохи 1, готового к CP-B. */
  async toLocked(): Promise<void> {
    await this.must("init", "--bolt", BOLT);
    await this.must(
      "checkpoint",
      "--bolt",
      BOLT,
      "--name",
      "plan",
      "--approved-by",
      "hana",
    );
    await this.must("phase", "--bolt", BOLT, "--set", "test-authoring");
    this.writeTests(["splits by heading", "joins parts"]);
    this.writePlan(
      `criteria:\n  "s#AC-1": { tests: ["${T_ONE}"] }\n  "s#AC-2": { tests: ["${T_TWO}"] }\n  "s#EC-1": { manual: "needs a 2 GB file" }`,
    );
    this.setTests(
      [
        failing("splits by heading", "AssertionError: expected 1 to be 2"),
        failing("joins parts", "NotImplementedError: joins"),
      ],
      1,
    );
    this.commitAll("tests and plan");
    await this.must("red", "--bolt", BOLT);
    await this.must("lock", "--bolt", BOLT);
  }

  /** EN: Passes CP-B and the first green gate: the bolt is in `verifying` of round 1. RU: Проходит CP-B и первые зеленые ворота: болт в `verifying` раунда 1. */
  async toVerifying(): Promise<void> {
    await this.toLocked();
    await this.must(
      "checkpoint",
      "--bolt",
      BOLT,
      "--name",
      "tests",
      "--approved-by",
      "hana",
    );
    this.setTests([passing("splits by heading"), passing("joins parts")], 0);
    await this.must("green", "--bolt", BOLT);
  }

  async must(...argv: string[]): Promise<GateRun> {
    const result = await this.run(...argv);
    if (result.code !== 0) {
      throw new Error(
        `aidlc-gate ${argv.join(" ")} exited ${String(result.code)}: ${result.stderr}${result.stdout}`,
      );
    }
    return result;
  }

  // -------------------------------------------------------------------------
  // EN: Role outputs.  RU: Выходные файлы ролей.
  // -------------------------------------------------------------------------

  /**
   * EN: Writes the report of one role for the current round with the reviewed tree of the last green gate.
   * RU: Записывает отчет одной роли для текущего раунда с проверенным деревом последних зеленых ворот.
   */
  writeRoleReport(
    role: Role,
    round: number,
    findings: readonly FindingBody[] = [],
    overrides: Record<string, unknown> = {},
  ): string {
    const state = this.state();
    const report: Record<string, unknown> = {
      schema: FINDINGS_SCHEMA,
      bolt: BOLT,
      round,
      role,
      base_commit: state.base_commit,
      reviewed_tree: state.last_green?.reviewed_tree ?? "b".repeat(40),
      coverage: [],
      ac_verdicts:
        role === "functional"
          ? ["s#AC-1", "s#AC-2", "s#EC-1"].map((ref) => ({
              ref,
              verdict: "compliant",
              evidence: ["src/x.ts:1"],
            }))
          : [],
      previous: [],
      findings,
      unknowns: [],
      ...overrides,
    };
    const path = join(
      this.paths.verificationDir,
      `round-${String(round)}`,
      `${role}.json`,
    );
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify(report, null, 2));
    return path;
  }

  writeAllRoles(
    round: number,
    findings: Partial<Record<Role, readonly FindingBody[]>> = {},
  ): void {
    for (const role of ["security", "functional", "edge-case"] as const) {
      this.writeRoleReport(role, round, findings[role] ?? []);
    }
  }

  writeVerdict(
    round: number,
    finding: string,
    overrides: Partial<Verdict> = {},
  ): void {
    const verdict = makeVerdict({ bolt: BOLT, round, finding, ...overrides });
    const path = join(
      this.paths.verificationDir,
      `round-${String(round)}`,
      "triage",
      `${finding}.${verdict.lens}.json`,
    );
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify(verdict, null, 2));
  }
}

export function failing(
  name: string,
  message: string,
  file = TEST_FILE,
): FakeTest {
  return { file, name, status: "failed", message };
}

export function passing(name: string, file = TEST_FILE): FakeTest {
  return { file, name, status: "passed" };
}

/**
 * EN: A functional finding that is load-bearing once confirmed (`ac-not-met`) and located in `src/x.ts`.
 * RU: Функциональное замечание, несущее после подтверждения (`ac-not-met`), в `src/x.ts`.
 */
export function acFinding(overrides: Partial<FindingBody> = {}): FindingBody {
  const body = makeFinding({
    category: "ac-not-met",
    rule: "s#AC-1",
    title: "Heading split is wrong",
    claim: "x is not derived from the heading",
    trigger: "heading with trailing spaces",
    impact: "wrong chunks",
    location: {
      file: PROD_FILE,
      line_start: 1,
      line_end: 1,
      symbol: "x",
      snippet: "export const x = 1;",
    },
    severity: "medium",
    confidence: 0.9,
    spec_ref: "s#AC-1",
    repro: { kind: "test", language: "ts", sketch: "expect(x).toBe(2)" },
    ...overrides,
  });
  delete body.attack;
  return body;
}

export { makeFinding, makeVerdict };

// ---------------------------------------------------------------------------
// EN: Single review round (bolt verification-gate-single-review): intent binding, decision lines, role runs, review
// EN: rounds, the configuration of a new snapshot, the legacy fixture and the ledger generator of the properties.
// RU: Единственный раунд проверки (болт verification-gate-single-review): привязка к намерению, строки решений, запуск
// RU: под ролью, раунды проверки, конфигурация нового снимка, фикстура прежнего вида и генератор журнала для свойств.
// ---------------------------------------------------------------------------

export type Loose = Record<string, unknown>;

export const LEVELS = ["supervised", "assisted", "autonomous"] as const;
export type Level = (typeof LEVELS)[number];

export const INTENT = "demo-intent-1a2b3c4d";
export const VERIFICATION_DIR = `memory-bank/bolts/${BOLT}/verification`;
export const STATE_FILE = `${VERIFICATION_DIR}/state.json`;
export const LEDGER_FILE = `${VERIFICATION_DIR}/findings.json`;
export const CONFLICTS_FILE = `${VERIFICATION_DIR}/conflicts.json`;
export const LOCK_FILE = `${VERIFICATION_DIR}/test-lock.json`;
export const BOLT_FILE = `memory-bank/bolts/${BOLT}/bolt.md`;
export const REQUIREMENTS_FILE = `memory-bank/intents/${INTENT}/requirements.md`;
export const EVENTS_FILE = `memory-bank/intents/${INTENT}/events.jsonl`;

// EN: Fields of a recommendation record (plan, design decision 6).
// RU: Поля записи по рекомендации (план, проектное решение 6).
export const RECOMMENDATION = {
  approver: "recommendation",
  decidedBy: "coordinator",
  rule: "single-review.recommendation",
  reason: "review after bolt end",
} as const;

export const BASE_TESTS = ["splits by heading", "joins parts"];

export const LEGACY_STATE_PATH = join(
  PACKAGE_ROOT,
  "testdata",
  "verification-gate-single-review-93c27685",
  "legacy-state.json",
);

/** EN: Standard error and output of a run. RU: Поток ошибок и вывод запуска. */
export function gateOutput(run: GateRun): string {
  return `${run.stderr}\n${run.stdout}`;
}

/**
 * EN: Binds the bolt to the intent `INTENT` at the given autonomy level, so decisions write `events.jsonl` lines.
 * RU: Привязывает болт к намерению `INTENT` с заданным уровнем автономности, чтобы решения писали строки `events.jsonl`.
 */
export function attachIntent(project: Project, level: Level): void {
  project.write({
    [BOLT_FILE]: `---\nid: ${BOLT}\nstatus: in-progress\ntype: tdd-verified-construction-bolt\nintent: ${INTENT}\n${SELECTION_BLOCK}---\n\n# Bolt\n`,
    [REQUIREMENTS_FILE]: `---\nintent: ${INTENT}\nstatus: construction\nautonomy: ${level}\n---\n\n# Requirements\n`,
  });
}

/** EN: Every line of `events.jsonl` of the intent. RU: Все строки `events.jsonl` намерения. */
export function eventLines(project: Project): Loose[] {
  if (!project.exists(EVENTS_FILE)) {
    return [];
  }
  return project
    .read(EVENTS_FILE)
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => JSON.parse(line) as Loose);
}

export function decisionLines(project: Project): Loose[] {
  return eventLines(project).filter((line) => line["type"] === "decision");
}

export function questionLines(project: Project): Loose[] {
  return eventLines(project).filter((line) => line["type"] === "question");
}

/**
 * EN: Contents of the files a refused command must leave unchanged (`null` for an absent file).
 * RU: Содержимое файлов, которые отклоненная команда должна оставить без изменений (`null` для отсутствующего файла).
 */
export function watchedFiles(project: Project): Record<string, string | null> {
  return Object.fromEntries(
    [
      STATE_FILE,
      LEDGER_FILE,
      CONFLICTS_FILE,
      LOCK_FILE,
      BOLT_FILE,
      EVENTS_FILE,
    ].map((path) => [path, project.exists(path) ? project.read(path) : null]),
  );
}

export function looseState(project: Project): Loose {
  return project.state() as unknown as Loose;
}

export function loopOf(project: Project): Loose {
  return project.state().config.loop as unknown as Loose;
}

export function ledgerOf(project: Project): Ledger {
  return project.readJson(LEDGER_FILE) as unknown as Ledger;
}

export function findingByTitle(
  project: Project,
  title: string,
): LedgerFinding | undefined {
  return ledgerOf(project).findings.find(
    (finding) => finding.report.title === title,
  );
}

/**
 * EN: Runs `aidlc-gate` with `--json` and extra environment variables (for example `AIDLC_ROLE=worker`).
 * RU: Запускает `aidlc-gate` с `--json` и дополнительными переменными окружения (например `AIDLC_ROLE=worker`).
 */
export async function runAs(
  project: Project,
  env: Readonly<Record<string, string>>,
  ...argv: string[]
): Promise<GateRun> {
  let stdout = "";
  let stderr = "";
  const code = await runCli(
    createGateCli({ now: project.clock }),
    [...argv, "--json"],
    {
      stdout: (text) => {
        stdout += text;
      },
      stderr: (text) => {
        stderr += text;
      },
      env: { AIDLC_GATE_LOCK_TIMEOUT_MS: "400", ...env },
      cwd: project.root,
    },
  );
  const last = stdout
    .trim()
    .split("\n")
    .filter((line) => line !== "")
    .at(-1);
  let json: Record<string, unknown> = {};
  if (last !== undefined) {
    try {
      json = JSON.parse(last) as Record<string, unknown>;
    } catch {
      json = {};
    }
  }
  return { code, stdout, stderr, json };
}

/**
 * EN: One review round: role reports, ingest, a verdict per planned triage item (`verdictOf` per finding title,
 * EN: default `confirm`) and tally. Every step works with the loop before and after the single review round.
 * RU: Один раунд проверки: отчеты ролей, ingest, вердикт для каждого пункта плана триажа (`verdictOf` по заголовку
 * RU: замечания, по умолчанию `confirm`) и tally. Каждый шаг работает с циклом до и после единственного раунда.
 */
export async function reviewRound(
  project: Project,
  round: number,
  findings: Partial<Record<Role, readonly FindingBody[]>>,
  verdictOf: (title: string) => VerdictValue = () => "confirm",
): Promise<void> {
  project.writeAllRoles(round, findings);
  await project.must("ingest", "--bolt", BOLT, "--round", String(round));
  const plan = await project.must("triage-plan", "--bolt", BOLT);
  const items = (plan.json["plan"] ?? []) as {
    finding: string;
    lens: Verdict["lens"];
  }[];
  const titles = new Map(
    ledgerOf(project).findings.map((finding) => [
      finding.id,
      finding.report.title,
    ]),
  );
  for (const item of items) {
    project.writeVerdict(round, item.finding, {
      lens: item.lens,
      verdict: verdictOf(titles.get(item.finding) ?? ""),
    });
  }
  await project.must("tally", "--bolt", BOLT, "--round", String(round));
}

/**
 * EN: Rewrites the test plan with the base criteria and the given finding extensions.
 * RU: Перезаписывает план тестов базовыми критериями и заданными расширениями замечаний.
 */
export function writePlanWith(
  project: Project,
  extensions: Record<string, { tests: string[]; epoch: number }>,
): void {
  const lines = Object.entries(extensions)
    .map(
      ([id, entry]) =>
        `  "${id}": { tests: ${JSON.stringify(entry.tests)}, epoch: ${String(entry.epoch)} }`,
    )
    .join("\n");
  project.writePlan(
    `criteria:\n  "s#AC-1": { tests: ["${T_ONE}"] }\n  "s#AC-2": { tests: ["${T_TWO}"] }\n  "s#EC-1": { manual: "needs a 2 GB file" }${
      lines === "" ? "" : `\nextensions:\n${lines}`
    }`,
  );
}

/**
 * EN: A confirmed-able security finding in `src/x.ts` (`attack` set, evidence in the bolt scope).
 * RU: Замечание безопасности в `src/x.ts`, пригодное для подтверждения (`attack` задан, доказательства в области болта).
 */
export function securityFinding(
  overrides: Partial<FindingBody> = {},
): FindingBody {
  return makeFinding({
    category: "command-injection",
    rule: "CWE-78",
    title: "Shell command built from input",
    claim: "x reaches a shell command unescaped",
    trigger: "x = '; rm -rf /'",
    impact: "arbitrary command execution",
    location: {
      file: PROD_FILE,
      line_start: 1,
      line_end: 1,
      symbol: "x",
      snippet: "export const x = 1;",
    },
    evidence: [{ ref: "src/x.ts:1", role: "source", note: "" }],
    severity: "high",
    confidence: 0.9,
    ...overrides,
  });
}

// EN: Project configuration of the verification config tests, without any loop key.
// RU: Конфигурация проекта для тестов настроек проверки, без ключей цикла.
export function projectConfig(loop?: Record<string, unknown>): Loose {
  return {
    schema: "aidlc-verification/v1",
    default_profile: "ts",
    profiles: {
      ts: {
        detect: ["package.json"],
        production_globs: ["src/**/*.ts"],
        test_globs: ["**/*.test.ts"],
        commands: {
          build: null,
          typecheck: null,
          lint: null,
          test: ["node", "tools/fake-test.mjs", "{out}"],
          test_selected: null,
          coverage: null,
          mutation: null,
        },
        report_format: "vitest-json",
        coverage_format: "lcov",
        sentinel: "NotImplementedError",
      },
    },
    ...(loop === undefined ? {} : { loop }),
  };
}

/**
 * EN: Effective configuration of a bolt initialised after the change, produced by the real loader.
 * RU: Эффективная конфигурация болта, инициализированного после изменения, полученная настоящим загрузчиком.
 */
export function singleRoundConfig(): EffectiveConfig {
  return resolveEffectiveConfig(
    parseVerificationConfig(stringify(projectConfig())),
    {
      cwd: PACKAGE_ROOT,
      override: {
        profile: "ts",
        roles: ["security", "functional", "edge-case"],
        roles_selected_by: "Test Developer",
      },
    },
  );
}

/** EN: The legacy state fixture (old loop limits, no rule version). RU: Фикстура прежнего состояния (старые лимиты, без версии правила). */
export function legacyStateFixture(): LoopState {
  return JSON.parse(readFileSync(LEGACY_STATE_PATH, "utf8")) as LoopState;
}

// EN: Generated content of one ledger finding.
// RU: Сгенерированное содержимое одного замечания журнала.
export interface FindingSeed {
  readonly category: string;
  readonly severity: (typeof SEVERITIES)[number];
  readonly confidence: number;
  readonly status: (typeof STATUSES)[number];
  readonly verification: (typeof VERIFICATION_STATUSES)[number];
  readonly origin: (typeof ORIGINS)[number];
  readonly needsDecision: boolean;
  readonly advisory: boolean;
  readonly fixAttempts: number;
  readonly hasRepro: boolean;
  readonly regression: boolean;
}

const findingSeed: fc.Arbitrary<FindingSeed> = fc.record({
  category: fc.constantFrom(
    "ac-not-met",
    "robustness",
    "command-injection",
    "standards-violation",
  ),
  severity: fc.constantFrom(...SEVERITIES),
  confidence: fc.double({ min: 0, max: 1, noNaN: true }),
  status: fc.constantFrom(...STATUSES),
  verification: fc.constantFrom(...VERIFICATION_STATUSES),
  origin: fc.constantFrom(...ORIGINS),
  needsDecision: fc.boolean(),
  advisory: fc.boolean(),
  fixAttempts: fc.nat({ max: 4 }),
  hasRepro: fc.boolean(),
  regression: fc.boolean(),
});

function ledgerFinding(seed: FindingSeed, index: number, round: number) {
  const id = `f-${index.toString(16).padStart(12, "0")}`;
  const finding: LedgerFinding = {
    id,
    fingerprint: id.repeat(2),
    group: id,
    reporters: ["functional"],
    first_round: 1,
    last_seen_round: round,
    baseline_state: "new",
    status: seed.status,
    verification: { status: seed.verification, votes: [] },
    severity: seed.severity,
    severity_reported: seed.severity,
    confidence: seed.confidence,
    load_bearing: false,
    needs_decision: seed.needsDecision,
    advisory: seed.advisory,
    fix_attempts: seed.fixAttempts,
    repro_tests: seed.hasRepro ? [`${TEST_FILE}::repro ${id}`] : [],
    regression_of: null,
    resolution: null,
    report: acFinding({
      category: seed.category,
      rule: seed.category === "standards-violation" ? "S-1" : "s#AC-1",
      severity: seed.severity,
      confidence: seed.confidence,
      origin: seed.origin,
      needs_decision: seed.needsDecision,
      title: `finding ${String(index)}`,
    }),
    history: [],
  };
  return finding;
}

/**
 * EN: A ledger of round `round` with any mix of findings (statuses, severities, verification, origin, decisions,
 * EN: repro tests, oscillations); every role of the round is `ok`.
 * RU: Журнал раунда `round` с любым набором замечаний (статусы, важность, проверка, происхождение, решения, repro-тесты,
 * RU: осцилляции); каждая роль раунда `ok`.
 */
export function ledgerArbitrary(round: number): fc.Arbitrary<Ledger> {
  return fc
    .array(findingSeed, { maxLength: 6 })
    .map((seeds) => seededLedger(round, seeds));
}

// EN: Default seed: an open, confirmed, introduced finding that is load-bearing (`ac-not-met`).
// RU: Затравка по умолчанию: открытое подтвержденное внесенное замечание, несущее (`ac-not-met`).
const DEFAULT_SEED: FindingSeed = {
  category: "ac-not-met",
  severity: "medium",
  confidence: 0.9,
  status: "OPEN",
  verification: "confirmed",
  origin: "introduced",
  needsDecision: false,
  advisory: false,
  fixAttempts: 0,
  hasRepro: false,
  regression: false,
};

/**
 * EN: A ledger of round `round` built from the given seeds (missing fields from `DEFAULT_SEED`); every role is `ok`.
 * RU: Журнал раунда `round`, построенный из заданных затравок (недостающие поля из `DEFAULT_SEED`); каждая роль `ok`.
 */
export function seededLedger(
  round: number,
  seeds: readonly Partial<FindingSeed>[],
): Ledger {
  const full = seeds.map((seed) => ({ ...DEFAULT_SEED, ...seed }));
  const findings = full.map((seed, index) =>
    ledgerFinding(seed, index + 1, round),
  );
  const oscillation = findings
    .filter((_, index) => full[index]?.regression === true)
    .map((finding) => finding.id);
  return {
    schema: LEDGER_SCHEMA,
    bolt: BOLT,
    rounds: [
      {
        round,
        roles: { security: "ok", functional: "ok", "edge-case": "ok" },
        oscillation,
      },
    ],
    findings,
    suppressed: [],
  } satisfies Ledger;
}

/**
 * EN: The termination table of design 4.8 as it was before the single review round (rounds, extra rounds, progress,
 * EN: fix attempts); the oracle of a legacy snapshot.
 * RU: Таблица завершения из дизайна 4.8 в виде, существовавшем до единственного раунда проверки (раунды,
 * RU: дополнительные раунды, прогресс, попытки исправления); эталон для снимка прежнего вида.
 */
export function legacyDecision(
  ledger: Ledger,
  state: LoopState,
  conflicts: ConflictsFile,
): DecisionResult {
  const escalate = (reason: string): DecisionResult => ({
    decision: "escalate",
    reasons: [reason],
    exitCode: 6,
  });
  const sets = workSets(
    ledger,
    (state.selected_for_fix ?? []).flatMap((item) => item.findings),
  );
  const entry = ledger.rounds.find((item) => item.round === state.round);
  if (openConflicts(conflicts).length > 0) return escalate("conflict");
  if (sets.needsDecision.length > 0) return escalate("decision-needed");
  if (Object.values(entry?.roles ?? {}).includes("failed")) {
    return escalate("verifier-failure");
  }
  if ((entry?.oscillation ?? []).length > 0) return escalate("oscillation");
  const work = [...sets.loadBearing, ...sets.reproRequired];
  if (work.length === 0) {
    return { decision: "done", reasons: ["clean"], exitCode: 0 };
  }
  // EN: Read loosely: the legacy keys are not part of the loop of a new snapshot.
  // RU: Чтение без строгих типов: прежних ключей нет в цикле нового снимка.
  const legacyLoop = state.config.loop as unknown as {
    max_rounds: number;
    max_fix_attempts: number;
  };
  const extraUsed = Number(
    (state as unknown as Loose)["extra_rounds_used"] ?? 0,
  );
  if (state.round >= legacyLoop.max_rounds + extraUsed) {
    return escalate("budget");
  }
  const previous = state.round_stats.find(
    (item) => item.round === state.round - 1,
  );
  if (
    state.round >= 2 &&
    previous !== undefined &&
    work.length >= previous.load_bearing + previous.repro_required
  ) {
    return escalate("no-progress");
  }
  if (
    work.some((finding) => finding.fix_attempts >= legacyLoop.max_fix_attempts)
  ) {
    return escalate("no-progress");
  }
  return {
    decision: "fix",
    reasons: [
      ...(sets.loadBearing.length > 0 ? ["open-load-bearing"] : []),
      ...(sets.reproRequired.length > 0 ? ["repro-required"] : []),
    ],
    exitCode: 3,
  };
}
