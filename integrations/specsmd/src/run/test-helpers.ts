// EN: Helpers of the `aidlc-run` tests: a topic repository with planned bolts of every type, a fake process runner
// EN: (Orca answers, `aidlc-git` run in process) and an in-process runner of the command line.
// RU: Помощники тестов `aidlc-run`: репозиторий topic с запланированными болтами всех типов, поддельный запуск процессов
// RU: (ответы Orca, `aidlc-git` внутри процесса) и запуск командной строки внутри процесса.
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join } from "node:path";
import { expect } from "vitest";
import { createGitCli } from "../git/cli.js";
import {
  INTENT_ID,
  REQUIREMENTS_PATH,
  UNIT,
  boltTrailers,
  commitAll,
  makeTopicEnv,
  type TopicEnv,
} from "../git/test-helpers.js";
import { runCli } from "../shared/cli.js";
import { ExecError, ExecTimeoutError } from "../shared/errors.js";
import { exec, type ExecOptions, type ExecResult } from "../shared/exec.js";
import {
  REPOSITORY_ROOT,
  gitSync,
  gitTestEnv,
  writeFiles,
} from "../shared/test-helpers.js";
import { createRunCli } from "./cli.js";
import type { Env, RunExec } from "./types.js";

export { cleanupTempDirs } from "../shared/test-helpers.js";

export const INTENT = INTENT_ID;
export const NOW = "2026-10-20T14:00:00Z";
export const WORKER_STAGE = "construction.worker";

// EN: Planned bolts of the fixture (unit `core`, intent `alpha-1a2b3c4d`).
// RU: Запланированные болты фикстуры (модуль `core`, намерение `alpha-1a2b3c4d`).
export const B = {
  // EN: tdd, avg_complexity 3, two stories, level high: row `long-bolt`.
  // RU: tdd, avg_complexity 3, две истории, уровень high: строка `long-bolt`.
  long: "core-long-1a2b3c4d",
  // EN: tdd, avg_complexity 1, four stories, level medium: row `long-bolt`.
  // RU: tdd, avg_complexity 1, четыре истории, уровень medium: строка `long-bolt`.
  many: "core-many-1a2b3c4d",
  // EN: tdd, avg_complexity 1, one story, level low: row `short-bolt`.
  // RU: tdd, avg_complexity 1, одна история, уровень low: строка `short-bolt`.
  short: "core-short-1a2b3c4d",
  simple: "core-simple-1a2b3c4d",
  ddd: "core-ddd-1a2b3c4d",
  spike: "core-spike-1a2b3c4d",
  // EN: `orca_required: [visible-terminal]` in `execution.yaml`.
  // RU: `orca_required: [visible-terminal]` в `execution.yaml`.
  visible: "core-visible-1a2b3c4d",
  // EN: `orca_required: [survive-restart]` in `execution.yaml`.
  // RU: `orca_required: [survive-restart]` в `execution.yaml`.
  restart: "core-restart-1a2b3c4d",
  // EN: Requires `missing` (never integrated) and `done` (integrated).
  // RU: Требует `missing` (не интегрирован) и `done` (интегрирован).
  needs: "core-needs-1a2b3c4d",
  // EN: Requires `done` only.
  // RU: Требует только `done`.
  ready: "core-ready-1a2b3c4d",
  done: "core-done-1a2b3c4d",
  missing: "core-missing-1a2b3c4d",
  active: "core-active-1a2b3c4d",
  unowned: "core-unowned-1a2b3c4d",
  dotdot: "core-dotdot-1a2b3c4d",
  absolute: "core-absolute-1a2b3c4d",
} as const;

export const BOLT_TYPES = [
  "simple-construction-bolt",
  "ddd-construction-bolt",
  "spike-bolt",
  "tdd-verified-construction-bolt",
] as const;

// EN: Bolt of each type, as planned in the fixture.
// RU: Болт каждого типа, как он запланирован в фикстуре.
export const BOLT_OF_TYPE: Readonly<
  Record<(typeof BOLT_TYPES)[number], string>
> = {
  "simple-construction-bolt": B.simple,
  "ddd-construction-bolt": B.ddd,
  "spike-bolt": B.spike,
  "tdd-verified-construction-bolt": B.long,
};

interface BoltSpec {
  readonly type: string;
  readonly status?: string;
  readonly avg: number;
  readonly stories: readonly string[];
  readonly level: "low" | "medium" | "high";
  readonly requires?: readonly string[];
  readonly owned?: readonly string[] | null;
}

const SPECS: Readonly<Record<string, BoltSpec>> = {
  [B.long]: {
    type: "tdd-verified-construction-bolt",
    avg: 3,
    stories: ["parse-input", "render-output"],
    level: "high",
  },
  [B.many]: {
    type: "tdd-verified-construction-bolt",
    avg: 1,
    stories: ["story-a", "story-b", "story-c", "story-d"],
    level: "medium",
  },
  [B.short]: {
    type: "tdd-verified-construction-bolt",
    avg: 1,
    stories: ["one-story"],
    level: "low",
  },
  [B.simple]: {
    type: "simple-construction-bolt",
    avg: 1,
    stories: ["simple-story"],
    level: "low",
  },
  [B.ddd]: {
    type: "ddd-construction-bolt",
    avg: 1,
    stories: ["domain-story"],
    level: "medium",
  },
  [B.spike]: {
    type: "spike-bolt",
    avg: 1,
    stories: ["spike-story"],
    level: "medium",
  },
  [B.visible]: {
    type: "spike-bolt",
    avg: 1,
    stories: ["visible-story"],
    level: "medium",
  },
  [B.restart]: {
    type: "simple-construction-bolt",
    avg: 1,
    stories: ["restart-story"],
    level: "low",
  },
  [B.needs]: {
    type: "simple-construction-bolt",
    avg: 1,
    stories: ["needs-story"],
    level: "low",
    requires: [B.missing, B.done],
  },
  [B.ready]: {
    type: "simple-construction-bolt",
    avg: 1,
    stories: ["ready-story"],
    level: "low",
    requires: [B.done],
  },
  [B.done]: {
    type: "simple-construction-bolt",
    status: "complete",
    avg: 1,
    stories: ["done-story"],
    level: "low",
  },
  [B.active]: {
    type: "simple-construction-bolt",
    status: "in-progress",
    avg: 1,
    stories: ["active-story"],
    level: "low",
  },
  [B.unowned]: {
    type: "simple-construction-bolt",
    avg: 1,
    stories: ["unowned-story"],
    level: "low",
    owned: null,
  },
  [B.dotdot]: {
    type: "simple-construction-bolt",
    avg: 1,
    stories: ["dotdot-story"],
    level: "low",
    owned: ["../outside/**"],
  },
  [B.absolute]: {
    type: "simple-construction-bolt",
    avg: 1,
    stories: ["absolute-story"],
    level: "low",
    owned: ["/etc/**"],
  },
};

/**
 * EN: Stories of a fixture bolt, in plan order.
 * RU: Истории болта фикстуры в порядке плана.
 */
export function storiesOf(bolt: string): readonly string[] {
  return SPECS[bolt]?.stories ?? [];
}

/**
 * EN: Type of a fixture bolt.
 * RU: Тип болта фикстуры.
 */
export function typeOf(bolt: string): string {
  return SPECS[bolt]?.type ?? "";
}

function boltMd(id: string, spec: BoltSpec): string {
  const requires = spec.requires ?? [];
  const owned = spec.owned === undefined ? ["src/**"] : spec.owned;
  return [
    "---",
    `id: ${id}`,
    `unit: ${UNIT}`,
    `intent: ${INTENT}`,
    `type: ${spec.type}`,
    `status: ${spec.status ?? "planned"}`,
    "stories:",
    ...spec.stories.map((story) => `  - ${story}`),
    ...(requires.length === 0
      ? ["requires_bolts: []"]
      : ["requires_bolts:", ...requires.map((item) => `  - ${item}`)]),
    ...(owned === null
      ? []
      : [
          "owned_paths:",
          ...owned.map((entry) => `  - ${JSON.stringify(entry)}`),
        ]),
    "complexity:",
    `  avg_complexity: ${String(spec.avg)}`,
    "  avg_uncertainty: 1",
    "  max_dependencies: 1",
    "  testing_scope: 2",
    "models:",
    "  complexity:",
    `    level: ${spec.level}`,
    "    source: override",
    "    score: 7",
    "    risk: []",
    "    rationale: fixture override",
    "    override_reason: fixture",
    "  pin: null",
    "---",
    "",
    `# Bolt ${id}`,
    "",
  ].join("\n");
}

/**
 * EN: Project model rules of the fixture: `claude-code` (haiku, sonnet, opus) and `codex`; `client` is the default.
 * RU: Правила моделей проекта фикстуры: `claude-code` (haiku, sonnet, opus) и `codex`; `client` - клиент по умолчанию.
 */
export function modelRulesYaml(client = "claude-code"): string {
  return `schema: aidlc-models/v1
default_client: ${client}
on_unavailable: nearest-higher
discovery:
  max_age_days: 30
clients:
  claude-code:
    tiers:
      fast: { models: [haiku] }
      standard: { models: [sonnet] }
      deep: { models: [opus] }
    effort: { low: low, medium: medium, high: high, max: max }
  codex:
    tiers:
      fast: { models: [codex-fast] }
      standard: { models: [codex-standard] }
      deep: { models: [codex-deep] }
    effort: { low: low, medium: medium, high: high }
`;
}

/**
 * EN: `memory-bank/execution.yaml` with `backend` and the `orca_required` entries of the fixture.
 * RU: `memory-bank/execution.yaml` с `backend` и записями `orca_required` фикстуры.
 */
export function executionYaml(
  backend: string,
  acceptCoordinatorPrompts = false,
): string {
  return `schema: aidlc-execution/v1
backend: ${backend}
max_parallel_bolts: 5
verifiers_per_bolt: 3
max_parallel_refuters: 4
min_free_memory_mb: 1024
tests:
  max_parallel_runs: 1
  max_workers: 2
accept_coordinator_prompts: ${String(acceptCoordinatorPrompts)}
orca_required:
  ${B.visible}: [visible-terminal]
  ${B.restart}: [survive-restart]
`;
}

export interface RunFixtureOptions {
  // EN: `execution.backend` of the intent frontmatter; absent by default.
  // RU: `execution.backend` во frontmatter намерения; по умолчанию отсутствует.
  readonly intentBackend?: string;
  // EN: `backend` of `memory-bank/execution.yaml`; `null` writes no file; `auto` by default.
  // RU: `backend` в `memory-bank/execution.yaml`; `null` - файла нет; по умолчанию `auto`.
  readonly projectBackend?: string | null;
  readonly acceptCoordinatorPrompts?: boolean;
  // EN: `executor` of `memory-bank/model-selection.local.yaml`; no file by default.
  // RU: `executor` в `memory-bank/model-selection.local.yaml`; по умолчанию файла нет.
  readonly personal?: string;
  readonly client?: string;
}

export interface RunFixture {
  readonly env: TopicEnv;
  // EN: Coordinator root: the topic worktree on `feature/x`.
  // RU: Корень координатора: worktree topic на `feature/x`.
  readonly root: string;
}

function repositoryFile(relative: string): string {
  return readFileSync(join(REPOSITORY_ROOT, relative), "utf8");
}

function boltTypeFiles(): Record<string, string> {
  const dir = ".specsmd/aidlc/templates/construction/bolt-types";
  const files: Record<string, string> = {};
  for (const name of readdirSync(join(REPOSITORY_ROOT, dir))) {
    if (name.endsWith(".md")) {
      files[`${dir}/${name}`] = repositoryFile(`${dir}/${name}`);
    }
  }
  return files;
}

/**
 * EN: Topic repository with the planned bolts, the repository catalogue, bolt types and verification config, the
 * EN: fixture model rules and settings; `done` is integrated by a commit with its trailers.
 * RU: Репозиторий topic с запланированными болтами, каталогом, типами болтов и конфигурацией проверки репозитория,
 * RU: правилами моделей и настройками фикстуры; `done` интегрирован коммитом с его трейлерами.
 */
export function makeRunFixture(options: RunFixtureOptions = {}): RunFixture {
  const files: Record<string, string> = {
    ".specsmd/aidlc/model-catalog.yaml": repositoryFile(
      ".specsmd/aidlc/model-catalog.yaml",
    ),
    "memory-bank/verification.yaml": repositoryFile(
      "memory-bank/verification.yaml",
    ),
    "memory-bank/model-selection.yaml": modelRulesYaml(options.client),
    ...boltTypeFiles(),
  };
  for (const [id, spec] of Object.entries(SPECS)) {
    files[`memory-bank/bolts/${id}/bolt.md`] = boltMd(id, spec);
  }
  const project =
    options.projectBackend === undefined ? "auto" : options.projectBackend;
  if (project !== null) {
    files["memory-bank/execution.yaml"] = executionYaml(
      project,
      options.acceptCoordinatorPrompts ?? false,
    );
  }
  if (options.personal !== undefined) {
    files["memory-bank/model-selection.local.yaml"] =
      `schema: aidlc-models-local/v1\nexecutor: ${options.personal}\n`;
  }
  const env = makeTopicEnv({ files });
  const root = env.repo;
  if (options.intentBackend !== undefined) {
    const path = join(root, REQUIREMENTS_PATH);
    const text = readFileSync(path, "utf8");
    const end = text.indexOf("\n---", 3);
    writeFileSync(
      path,
      `${text.slice(0, end)}\nexecution:\n  backend: ${options.intentBackend}${text.slice(end)}`,
    );
    commitAll(root, "set the intent backend");
  }
  gitSync(
    root,
    "commit",
    "-q",
    "--allow-empty",
    "-m",
    `merge(${INTENT}): integrate bolt ${B.done}`,
    "-m",
    boltTrailers(B.done, INTENT),
  );
  return { env, root };
}

// EN: Environment of a runner call: `PATH` and `HOME` of the test process, no `ORCA_*` or `AIDLC_*` variable.
// RU: Окружение вызова исполнителя: `PATH` и `HOME` тестового процесса, без переменных `ORCA_*` и `AIDLC_*`.
export function cleanEnv(extra: Env = {}): Env {
  return {
    PATH: process.env["PATH"],
    HOME: process.env["HOME"],
    ...extra,
  };
}

export type OrcaMode =
  "reachable" | "missing" | "failing" | "timeout" | "dispatch";

export interface FakeExecOptions {
  readonly orca?: OrcaMode;
  // EN: Exit code of `aidlc-git bolt start`; the real command runs in process when absent.
  // RU: Код завершения `aidlc-git bolt start`; без него настоящая команда выполняется в процессе.
  readonly gitExit?: number;
}

export interface FakeExec {
  readonly exec: RunExec;
  // EN: Every call, in order.
  // RU: Все вызовы по порядку.
  readonly calls: string[][];
  // EN: Options of every call, in order.
  // RU: Опции всех вызовов по порядку.
  readonly options: ExecOptions[];
  // EN: Orca calls (program name `orca`, `orca-ide`, `orca-dev`).
  // RU: Вызовы Orca (программа `orca`, `orca-ide`, `orca-dev`).
  orcaCalls(): string[][];
  // EN: `status` calls of Orca: one per probe.
  // RU: Вызовы Orca `status`: по одному на проверку.
  statusCalls(): string[][];
  // EN: `aidlc-git` calls (arguments after the program word).
  // RU: Вызовы `aidlc-git` (аргументы после слова программы).
  gitCalls(): string[][];
}

const GIT_WORD = /^aidlc-git(?:\.js|\.ts)?$/;
const ORCA_WORD = /^orca(?:-ide|-dev)?$/;

function result(
  argv: readonly string[],
  status: number,
  stdout = "",
  stderr = "",
): ExecResult {
  return {
    argv,
    status,
    signal: null,
    stdout,
    stderr,
    stdoutBytes: Buffer.from(stdout),
    durationMs: 1,
  };
}

const answer = (value: unknown): string =>
  `${JSON.stringify({ id: "x", ok: true, result: value })}\n`;

/**
 * EN: Process runner of the runner tests: Orca answers by `mode`, `aidlc-git` runs in process on the fixture (or fails
 * EN: with `gitExit`), every other program runs for real.
 * RU: Запуск процессов тестов исполнителя: Orca отвечает по `mode`, `aidlc-git` выполняется в процессе на фикстуре (или
 * RU: завершается с `gitExit`), прочие программы запускаются по-настоящему.
 */
export function makeFakeExec(
  fixture: RunFixture,
  options: FakeExecOptions = {},
): FakeExec {
  const calls: string[][] = [];
  const recorded: ExecOptions[] = [];
  const mode = options.orca ?? "reachable";
  const gitAt = (argv: readonly string[]): number =>
    argv.findIndex((word) => GIT_WORD.test(basename(word)));
  const isOrca = (argv: readonly string[]): boolean =>
    ORCA_WORD.test(basename(argv[0] ?? ""));
  const run: RunExec = async (argv, given) => {
    const execOptions = given ?? {};
    calls.push([...argv]);
    recorded.push(execOptions);
    const at = gitAt(argv);
    if (at >= 0) {
      if (options.gitExit !== undefined) {
        return result(
          argv,
          options.gitExit,
          "",
          "error: worktree path is taken by another bolt\n",
        );
      }
      let stdout = "";
      let stderr = "";
      const code = await runCli(
        createGitCli(fixture.env.deps),
        argv.slice(at + 1),
        {
          stdout: (text) => {
            stdout += text;
          },
          stderr: (text) => {
            stderr += text;
          },
          env: gitTestEnv(),
          cwd: execOptions.cwd ?? fixture.root,
        },
      );
      return result(argv, code, stdout, stderr);
    }
    if (isOrca(argv)) {
      const [, first, second] = argv;
      if (first === "status") {
        if (mode === "missing") {
          throw new ExecError(
            argv,
            `cannot start ${argv[0] ?? ""}: spawn ${argv[0] ?? ""} ENOENT`,
            { spawnErrorCode: "ENOENT" },
          );
        }
        if (mode === "timeout") {
          throw new ExecTimeoutError(argv, execOptions.timeoutMs ?? 5000);
        }
        if (mode === "failing") {
          return result(argv, 7, "", "runtime failed\n");
        }
        return result(argv, 0, answer({ runtime: { reachable: true } }));
      }
      if (first === "worktree" && second === "current") {
        return result(
          argv,
          0,
          answer({ worktree: { path: execOptions.cwd ?? fixture.root } }),
        );
      }
      if (first === "orchestration" && second === "check") {
        return result(
          argv,
          0,
          answer(
            mode === "dispatch"
              ? { dispatchId: "ctx_0123456789ab", messages: [] }
              : { messages: [] },
          ),
        );
      }
      return result(argv, 0, answer({ started: true }));
    }
    return exec(argv, execOptions);
  };
  return {
    exec: run,
    calls,
    options: recorded,
    orcaCalls: () => calls.filter((call) => isOrca(call)),
    statusCalls: () =>
      calls.filter((call) => isOrca(call) && call[1] === "status"),
    gitCalls: () =>
      calls
        .filter((call) => gitAt(call) >= 0)
        .map((call) => call.slice(gitAt(call) + 1)),
  };
}

export interface RunResult {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
  // EN: Last JSON line of stdout, `null` when there is none.
  // RU: Последняя строка JSON в stdout, `null`, если ее нет.
  readonly json: Record<string, unknown> | null;
}

export interface RunOptions {
  readonly env?: Env;
  readonly exec?: RunExec;
  readonly cwd?: string;
}

function lastJson(stdout: string): Record<string, unknown> | null {
  const line = stdout
    .trim()
    .split("\n")
    .filter((text) => text.startsWith("{"))
    .at(-1);
  if (line === undefined) {
    return null;
  }
  try {
    return JSON.parse(line) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * EN: Runs `aidlc-run` in process in the fixture root on Linux with the clean environment.
 * RU: Запускает `aidlc-run` в процессе в корне фикстуры на Linux с чистым окружением.
 */
export async function runRun(
  fixture: RunFixture | string,
  argv: readonly string[],
  options: RunOptions = {},
): Promise<RunResult> {
  let stdout = "";
  let stderr = "";
  const cwd =
    options.cwd ?? (typeof fixture === "string" ? fixture : fixture.root);
  const code = await runCli(
    createRunCli({
      ...(options.exec === undefined ? {} : { exec: options.exec }),
      platform: "linux",
      now: () => NOW,
    }),
    argv,
    {
      stdout: (text) => {
        stdout += text;
      },
      stderr: (text) => {
        stderr += text;
      },
      env: options.env ?? cleanEnv(),
      cwd,
    },
  );
  return { code, stdout, stderr, json: lastJson(stdout) };
}

/**
 * EN: The `result` object of a `--json` run, `{}` when absent.
 * RU: Объект `result` запуска с `--json`, `{}`, если его нет.
 */
export function resultOf(run: RunResult): Record<string, unknown> {
  const value = run.json?.["result"];
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : {};
}

/**
 * EN: Record field of an object, `{}` when it is not an object.
 * RU: Поле-объект, `{}`, если это не объект.
 */
export function field(
  value: Record<string, unknown>,
  name: string,
): Record<string, unknown> {
  const inner = value[name];
  return typeof inner === "object" && inner !== null && !Array.isArray(inner)
    ? (inner as Record<string, unknown>)
    : {};
}

/**
 * EN: Starts a bolt (not a dry run) with Orca reachable and expects exit 0; returns the result.
 * RU: Запускает болт (не пробный прогон) при доступном Orca и ожидает код 0; возвращает результат.
 */
export async function startBolt(
  fixture: RunFixture,
  bolt: string,
  backend: string,
  fake?: FakeExec,
): Promise<Record<string, unknown>> {
  const run = await runRun(
    fixture,
    ["start", bolt, "--backend", backend, "--json"],
    { exec: (fake ?? makeFakeExec(fixture)).exec },
  );
  expect(run.code, run.stderr).toBe(0);
  return resultOf(run);
}

export const runDir = (root: string, bolt: string): string =>
  join(root, "memory-bank", "bolts", bolt, "run");
export const briefPath = (root: string, bolt: string): string =>
  join(runDir(root, bolt), "brief.md");
export const profilePath = (root: string, bolt: string): string =>
  join(runDir(root, bolt), "permissions.json");
export const runStateFile = (root: string): string =>
  join(root, "memory-bank", "intents", INTENT, "run-state.json");
export const runsLog = (root: string, bolt: string): string =>
  join(root, "memory-bank", "bolts", bolt, "model-runs.jsonl");

/**
 * EN: Branch `bolt/<id>` exists in the repository.
 * RU: Ветка `bolt/<id>` существует в репозитории.
 */
export function hasBoltBranch(fixture: RunFixture, bolt: string): boolean {
  return (
    gitSync(fixture.root, "branch", "--list", `bolt/${bolt}`).trim() !== ""
  );
}

/**
 * EN: Nothing of a start exists: no bolt branch, no worktree directory, no run directory, no run state.
 * RU: Ничего от запуска нет: ни ветки болта, ни каталога worktree, ни каталога запуска, ни состояния запусков.
 */
export function expectNothingCreated(fixture: RunFixture, bolt: string): void {
  expect(hasBoltBranch(fixture, bolt), "bolt branch").toBe(false);
  expect(existsSync(join(fixture.env.root, `bolt-${bolt}`)), "worktree").toBe(
    false,
  );
  expect(existsSync(runDir(fixture.root, bolt)), "run directory").toBe(false);
  expect(existsSync(runStateFile(fixture.root)), "run state").toBe(false);
}

/**
 * EN: The run entry of a bolt anywhere in `run-state.json`, `undefined` when absent or unreadable.
 * RU: Запись запуска болта в любом месте `run-state.json`, `undefined`, если ее нет или файл не читается.
 */
export function runEntryOf(
  root: string,
  bolt: string,
): Record<string, unknown> | undefined {
  if (!existsSync(runStateFile(root))) {
    return undefined;
  }
  let state: unknown;
  try {
    state = JSON.parse(readFileSync(runStateFile(root), "utf8"));
  } catch {
    return undefined;
  }
  const visit = (value: unknown): Record<string, unknown> | undefined => {
    if (Array.isArray(value)) {
      for (const item of value) {
        const found = visit(item);
        if (found !== undefined) {
          return found;
        }
      }
      return undefined;
    }
    if (typeof value === "object" && value !== null) {
      const record = value as Record<string, unknown>;
      if (record["bolt"] === bolt) {
        return record;
      }
      for (const inner of Object.values(record)) {
        const found = visit(inner);
        if (found !== undefined) {
          return found;
        }
      }
    }
    return undefined;
  };
  return visit(state);
}

/**
 * EN: Lines of a JSONL file as objects; an absent file has none.
 * RU: Строки JSONL-файла как объекты; у отсутствующего файла их нет.
 */
export function jsonLines(file: string): Record<string, unknown>[] {
  if (!existsSync(file)) {
    return [];
  }
  return readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line) as Record<string, unknown>);
}

/**
 * EN: Copies a repository file into a fixture root.
 * RU: Копирует файл репозитория в корень фикстуры.
 */
export function copyRepositoryFile(root: string, relative: string): void {
  const target = join(root, relative);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(join(REPOSITORY_ROOT, relative), target);
}

export { writeFiles };
