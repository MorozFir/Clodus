// EN: Helpers shared by the tests of the loop control only; excluded from the build and from coverage.
// RU: Вспомогательные функции только для тестов управления циклом; исключены из сборки и покрытия.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { stringify } from "yaml";
import { runCli } from "../../shared/cli.js";
import { gitSync, makeRepo, writeFiles } from "../../shared/test-helpers.js";
import { makeFinding, makeVerdict } from "../ledger/test-helpers.js";
import type { FindingBody, Role, Verdict } from "../ledger/types.js";
import { FINDINGS_SCHEMA } from "../ledger/types.js";
import {
  makeEffective,
  vitestJson,
  type FakeTest,
} from "../tests/test-helpers.js";
import type { EffectiveConfig } from "../tests/types.js";
import { createGateCli } from "./gate-cli.js";
import { boltPaths, type BoltPaths } from "./paths.js";
import { createState } from "./state.js";
import { LOOP_STATE_SCHEMA, type LoopState } from "./types.js";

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
      [`memory-bank/bolts/${BOLT}/bolt.md`]: `---\nid: ${BOLT}\nstatus: in-progress\ntype: ${options.boltType ?? "tdd-verified-construction-bolt"}\n---\n\n# Bolt\n`,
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
