// EN: Helpers shared by the scheduler tests only: fixture bolts and intents, loop state files, fake ports, the command
// EN: runner and small git repositories with bolt worktrees. Excluded from the build and from coverage.
// RU: Вспомогательные функции только для тестов планировщика: болты и интенты фикстур, файлы состояния цикла, поддельные
// RU: порты, запуск команд и небольшие git-репозитории с worktree болтов. Исключены из сборки и покрытия.
import { readFileSync, realpathSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect } from "vitest";
import {
  gitSync,
  gitSyncEnv,
  makeRepo,
  makeTempDir,
  PACKAGE_ROOT,
  writeFiles,
} from "../../shared/test-helpers.js";
import {
  runSchedulerCommand,
  type SchedulerCommandResult,
} from "./commands.js";
import { DEFAULT_LIMITS } from "./limits.js";
import type { OrcaWorkerState, SchedulerPorts } from "./ports.js";
import type {
  BlockedBolt,
  BoltNode,
  ClassifiedRun,
  ExecutionLimits,
  LimitKey,
  LimitsReport,
  LimitSource,
  LoadedLimits,
  RunEntry,
  RunState,
} from "./types.js";

export const INTENT = "demo-1a2b3c4d";
export const OTHER_INTENT = "other-9f8e7d6c";
export const UNIT = "core";
export const A = "demo-a-1a2b3c4d";
export const B = "demo-b-1a2b3c4d";
export const C = "demo-c-1a2b3c4d";
export const D = "demo-d-1a2b3c4d";
export const E = "demo-e-1a2b3c4d";
export const F = "demo-f-1a2b3c4d";
export const FOREIGN = "other-x-9f8e7d6c";
export const MISSING = "ghost-z-1a2b3c4d";
export const TOPIC = "feature/demo";
export const NOW = "2026-10-20T12:00:00Z";
export const VERIFIED = "tdd-verified-construction-bolt";
export const SIMPLE = "simple-construction-bolt";
export const EXECUTION_PATH = "memory-bank/execution.yaml";
export const VERIFICATION_PATH = "memory-bank/verification.yaml";
export const FIXTURES = join(
  PACKAGE_ROOT,
  "testdata",
  "bolt-execution-scheduler-44ef99e2",
);

export const fixedClock = (): Date => new Date(NOW);

/**
 * EN: A clock that the test moves forward explicitly.
 * RU: Часы, которые тест явно сдвигает вперед.
 */
export interface ManualClock {
  readonly now: () => Date;
  advance(seconds: number): string;
  iso(): string;
}

export function manualClock(start: string = NOW): ManualClock {
  let current = Date.parse(start);
  const iso = (): string =>
    new Date(current).toISOString().replace(/\.\d{3}Z$/, "Z");
  return {
    now: () => new Date(current),
    advance(seconds: number): string {
      current += seconds * 1000;
      return iso();
    },
    iso,
  };
}

export interface BoltOptions {
  readonly intent?: string;
  readonly unit?: string;
  readonly type?: string;
  readonly status?: string;
  readonly stage?: string;
  readonly requires?: readonly string[];
  /** EN: Raw YAML lines that replace the `requires_bolts` key. RU: Сырые строки YAML вместо ключа `requires_bolts`. */
  readonly requiresRaw?: readonly string[];
  readonly enables?: readonly string[];
  /** EN: `null` omits the key; `[]` writes an empty list. RU: `null` опускает ключ; `[]` пишет пустой список. */
  readonly ownedPaths?: readonly string[] | null;
}

function listLines(key: string, items: readonly string[]): string[] {
  return items.length === 0
    ? [`${key}: []`]
    : [`${key}:`, ...items.map((item) => `  - ${JSON.stringify(item)}`)];
}

/**
 * EN: Text of a `bolt.md` with the frontmatter keys read by the scheduler.
 * RU: Текст `bolt.md` с ключами frontmatter, которые читает планировщик.
 */
export function boltMd(id: string, options: BoltOptions = {}): string {
  const owned =
    options.ownedPaths === undefined ? [`src/${id}/**`] : options.ownedPaths;
  return [
    "---",
    `id: ${id}`,
    `unit: ${options.unit ?? UNIT}`,
    `intent: ${options.intent ?? INTENT}`,
    `type: ${options.type ?? VERIFIED}`,
    `status: ${options.status ?? "planned"}`,
    ...(options.stage === undefined ? [] : [`current_stage: ${options.stage}`]),
    ...(options.requiresRaw ??
      listLines("requires_bolts", options.requires ?? [])),
    ...listLines("enables_bolts", options.enables ?? []),
    ...(owned === null ? [] : listLines("owned_paths", owned)),
    "---",
    "",
    `# Bolt: ${id}`,
    "",
  ].join("\n");
}

/**
 * EN: Text of the `requirements.md` of an intent whose topic branch is `TOPIC`.
 * RU: Текст `requirements.md` интента с веткой topic `TOPIC`.
 */
export function requirementsMd(intent: string = INTENT): string {
  return [
    "---",
    `intent: ${intent}`,
    "phase: construction",
    "status: in-progress",
    "git:",
    "  schema: aidlc-git-state/v2",
    `  topic_branch: ${TOPIC}`,
    "  target_branch: dev",
    "---",
    "",
    `# Requirements: ${intent}`,
    "",
  ].join("\n");
}

export const boltPath = (id: string): string =>
  `memory-bank/bolts/${id}/bolt.md`;

/**
 * EN: Files of the intent `INTENT` (its `requirements.md`) and of the given bolts.
 * RU: Файлы интента `INTENT` (его `requirements.md`) и указанных болтов.
 */
export function intentFiles(
  bolts: Readonly<Record<string, BoltOptions>>,
): Record<string, string> {
  const files: Record<string, string> = {
    [`memory-bank/intents/${INTENT}/requirements.md`]: requirementsMd(),
  };
  for (const [id, options] of Object.entries(bolts)) {
    files[boltPath(id)] = boltMd(id, options);
  }
  return files;
}

/**
 * EN: A temporary repository root (not a git repository) with the intent and its bolts.
 * RU: Временный корень репозитория (не git) с интентом и его болтами.
 */
export function makeIntentRoot(
  bolts: Readonly<Record<string, BoltOptions>>,
  extra: Readonly<Record<string, string>> = {},
): string {
  const root = realpathSync(makeTempDir("aidlc-scheduler-"));
  writeFiles(root, { ...intentFiles(bolts), ...extra });
  return root;
}

/**
 * EN: Text of `memory-bank/execution.yaml` with the schema line and the given lines.
 * RU: Текст `memory-bank/execution.yaml` со строкой схемы и заданными строками.
 */
export function executionYaml(...lines: string[]): string {
  return ["schema: aidlc-execution/v1", ...lines, ""].join("\n");
}

export function runStateFile(root: string, intent: string = INTENT): string {
  return join(root, "memory-bank", "intents", intent, "run-state.json");
}

/**
 * EN: A run entry of the fixture loop state; a running orca run by default.
 * RU: Запись запуска фикстуры состояния цикла; по умолчанию выполняющийся запуск orca.
 */
export function runEntry(
  bolt: string,
  overrides: Partial<RunEntry> = {},
): RunEntry {
  return {
    bolt,
    backend: "orca",
    rule: "fixture",
    model: "fixture-model",
    effort: null,
    worktree: null,
    branch: null,
    handle: `orca-${bolt}`,
    status: "running",
    started: NOW,
    ended: null,
    limits: DEFAULT_LIMITS,
    notes: [],
    ...overrides,
  };
}

/**
 * EN: A finished run (ended one hour after `NOW`).
 * RU: Завершенный запуск (окончен через час после `NOW`).
 */
export function finishedRun(
  bolt: string,
  overrides: Partial<RunEntry> = {},
): RunEntry {
  return runEntry(bolt, {
    status: "finished",
    ended: "2026-10-20T13:00:00Z",
    ...overrides,
  });
}

/**
 * EN: Writes `run-state.json` of the intent with the given runs.
 * RU: Записывает `run-state.json` интента с заданными запусками.
 */
export function writeRunState(
  root: string,
  runs: readonly RunEntry[],
  intent: string = INTENT,
): void {
  const file = runStateFile(root, intent);
  mkdirSync(dirname(file), { recursive: true });
  const state: RunState = { schema: "aidlc-run-state/v1", intent, runs };
  writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`);
}

export function readRunStateFile(
  root: string,
  intent: string = INTENT,
): RunState {
  return JSON.parse(
    readFileSync(runStateFile(root, intent), "utf8"),
  ) as RunState;
}

export interface FakePortsOptions {
  readonly integrated?: Iterable<string>;
  /** EN: `null` means that the free memory is unknown. RU: `null` означает, что свободная память неизвестна. */
  readonly memMb?: number | null;
  readonly workers?: Readonly<Record<string, OrcaWorkerState>>;
  /** EN: Keep the real integration check. RU: Оставить настоящую проверку интеграции. */
  readonly realIntegration?: boolean;
  readonly onStop?: (handle: string) => void;
}

/**
 * EN: Fake ports with a mutable integration set, Orca workers and the record of stopped workers; git and the file
 * EN: system stay real.
 * RU: Поддельные порты с изменяемым множеством интеграций, воркерами Orca и записью остановленных воркеров; git и
 * RU: файловая система остаются настоящими.
 */
export class FakePorts {
  readonly integrated: Set<string>;
  readonly workers: Map<string, OrcaWorkerState>;
  readonly stopped: string[] = [];
  memMb: number | undefined;
  readonly ports: Partial<SchedulerPorts>;

  constructor(options: FakePortsOptions = {}) {
    this.integrated = new Set(options.integrated ?? []);
    this.workers = new Map(Object.entries(options.workers ?? {}));
    this.memMb = options.memMb === null ? undefined : (options.memMb ?? 65_536);
    const onStop = options.onStop;
    this.ports = {
      memAvailableMb: () => Promise.resolve(this.memMb),
      orcaWorker: (handle) =>
        Promise.resolve(this.workers.get(handle) ?? "dead"),
      stopOrcaWorker: (handle) => {
        onStop?.(handle);
        this.stopped.push(handle);
        this.workers.delete(handle);
        return Promise.resolve();
      },
      ...(options.realIntegration === true
        ? {}
        : {
            isIntegrated: (_root: string, _intent: string, bolt: string) =>
              Promise.resolve(this.integrated.has(bolt)),
          }),
    };
  }
}

export function fakePorts(options: FakePortsOptions = {}): FakePorts {
  return new FakePorts(options);
}

/**
 * EN: Runs a scheduler command with the fixed clock.
 * RU: Выполняет команду планировщика с фиксированными часами.
 */
export function run(
  root: string,
  argv: readonly string[],
  ports: Partial<SchedulerPorts> = fakePorts().ports,
  now: () => Date = fixedClock,
): Promise<SchedulerCommandResult> {
  return runSchedulerCommand(argv, { root, now, ports });
}

function describeRun(result: SchedulerCommandResult): string {
  return `exit ${String(result.exitCode)}\nstdout: ${result.stdout}\nstderr: ${result.stderr}`;
}

/**
 * EN: The `result` object of a JSON output, whatever the exit code.
 * RU: Объект `result` вывода JSON при любом коде завершения.
 */
// EN: The caller names the shape of the parsed JSON; the type parameter is the cast target.
// RU: Вызывающий называет форму разобранного JSON; параметр типа - цель приведения.
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- cast target of parsed JSON
export function resultAny<T>(result: SchedulerCommandResult): T {
  const document = JSON.parse(result.stdout) as { result?: T };
  expect(document.result, describeRun(result)).toBeDefined();
  return document.result as T;
}

/**
 * EN: The `result` object of a successful JSON output.
 * RU: Объект `result` успешного вывода JSON.
 */
// EN: The caller names the shape of the parsed JSON; the type parameter is the cast target.
// RU: Вызывающий называет форму разобранного JSON; параметр типа - цель приведения.
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- cast target of parsed JSON
export function resultOf<T>(result: SchedulerCommandResult): T {
  expect(result.exitCode, describeRun(result)).toBe(0);
  return resultAny<T>(result);
}

function documents(result: SchedulerCommandResult): Record<string, unknown>[] {
  const found: Record<string, unknown>[] = [];
  for (const text of [result.stdout, result.stderr]) {
    try {
      const value = JSON.parse(text) as unknown;
      if (typeof value === "object" && value !== null) {
        found.push(value as Record<string, unknown>);
      }
    } catch {
      // EN: Not a JSON document. RU: Не документ JSON.
    }
  }
  return found;
}

/**
 * EN: The `error` document of a failed JSON output (stdout or stderr), checked against the exit code.
 * RU: Документ `error` неудачного вывода JSON (stdout или stderr), сверенный с кодом завершения.
 */
export function errorOf(
  result: SchedulerCommandResult,
  exitCode: number,
): { exit_code: number; message: string } {
  expect(result.exitCode, describeRun(result)).toBe(exitCode);
  const error = documents(result)
    .map((document) => document["error"])
    .find((value) => typeof value === "object" && value !== null) as
    { exit_code: number; message: string } | undefined;
  expect(error, describeRun(result)).toBeDefined();
  expect(error?.exit_code).toBe(exitCode);
  expect(typeof error?.message).toBe("string");
  return error as { exit_code: number; message: string };
}

/**
 * EN: True when stdout or stderr holds a `result` document.
 * RU: True, если stdout или stderr содержит документ `result`.
 */
export function hasResult(result: SchedulerCommandResult): boolean {
  return documents(result).some((document) => "result" in document);
}

/**
 * EN: Asserts that the keys of every object in `value` are in sorted order.
 * RU: Проверяет, что ключи каждого объекта в `value` идут в отсортированном порядке.
 */
export function expectSortedKeys(value: unknown, path = "$"): void {
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      expectSortedKeys(item, `${path}[${String(index)}]`);
    });
    return;
  }
  if (typeof value === "object" && value !== null) {
    const keys = Object.keys(value);
    expect(keys, path).toEqual([...keys].sort());
    for (const key of keys) {
      expectSortedKeys(
        (value as Record<string, unknown>)[key],
        `${path}.${key}`,
      );
    }
  }
}

/**
 * EN: Reasons of a blocked bolt, empty when the bolt is not blocked.
 * RU: Причины заблокированного болта, пусто, если болт не заблокирован.
 */
export function reasonsOf(
  blocked: readonly BlockedBolt[],
  bolt: string,
): readonly string[] {
  return blocked.find((item) => item.bolt === bolt)?.reasons ?? [];
}

/**
 * EN: View of the `state` result.
 * RU: Представление результата `state`.
 */
export interface StateView {
  readonly runs: readonly ClassifiedRun[];
  readonly ready: readonly string[];
  readonly blocked: readonly BlockedBolt[];
  readonly running: readonly string[];
  readonly limits: LimitsReport;
}

/**
 * EN: An in-memory bolt node.
 * RU: Узел болта в памяти.
 */
export function node(
  id: string,
  options: {
    readonly requires?: readonly string[];
    readonly enables?: readonly string[];
    readonly ownedPaths?: readonly string[];
    readonly status?: string;
    readonly type?: string;
  } = {},
): BoltNode {
  return {
    id,
    intent: INTENT,
    unit: UNIT,
    type: options.type ?? VERIFIED,
    status: options.status ?? "planned",
    stage: null,
    requires: options.requires ?? [],
    enables: options.enables ?? [],
    ownedPaths: options.ownedPaths ?? [`src/${id}/**`],
    notes: [],
  };
}

const LIMIT_KEYS: readonly LimitKey[] = [
  "backend",
  "max_parallel_bolts",
  "verifiers_per_bolt",
  "max_parallel_refuters",
  "min_free_memory_mb",
  "tests.max_parallel_runs",
  "tests.max_workers",
];

/**
 * EN: Loaded limits built in memory: the given top-level values with source `file`, the rest defaults.
 * RU: Загруженные лимиты, построенные в памяти: заданные значения верхнего уровня с источником `file`, остальное - по
 * RU: умолчанию.
 */
export function loadedLimits(
  overrides: Partial<Omit<ExecutionLimits, "tests">> = {},
): LoadedLimits {
  const limits: ExecutionLimits = { ...DEFAULT_LIMITS, ...overrides };
  const sources = Object.fromEntries(
    LIMIT_KEYS.map((key) => [key, key in overrides ? "file" : "default"]),
  ) as Record<LimitKey, LimitSource>;
  return { limits, sources, file: EXECUTION_PATH };
}

export function emptyState(intent: string = INTENT): RunState {
  return { schema: "aidlc-run-state/v1", intent, runs: [] };
}

// ---------------------------------------------------------------------------------------------------------------------
// EN: Git fixtures: the topic branch checked out in the main work tree, bolt worktrees on `bolt/<id>`.
// RU: Git-фикстуры: ветка topic выбрана в основном рабочем дереве, worktree болтов на `bolt/<id>`.
// ---------------------------------------------------------------------------------------------------------------------

/**
 * EN: A repository on `TOPIC` with the intent and its bolts committed.
 * RU: Репозиторий на `TOPIC` с закоммиченными интентом и его болтами.
 */
export function makeTopicRepo(
  bolts: Readonly<Record<string, BoltOptions>>,
): string {
  const repo = realpathSync(makeRepo());
  gitSync(repo, "switch", "-q", "-c", TOPIC);
  writeFiles(repo, intentFiles(bolts));
  gitSync(repo, "add", "-A");
  gitSync(repo, "commit", "-q", "-m", `docs(${INTENT}): plan bolts`);
  return repo;
}

/**
 * EN: Adds the worktree of a bolt on a new branch `bolt/<id>` from `TOPIC`; returns its real path.
 * RU: Добавляет worktree болта на новой ветке `bolt/<id>` от `TOPIC`; возвращает его реальный путь.
 */
export function addBoltWorktree(repo: string, id: string): string {
  const parent = realpathSync(makeTempDir("aidlc-scheduler-wt-"));
  const dir = join(parent, id);
  gitSync(repo, "worktree", "add", "-q", "-b", `bolt/${id}`, dir, TOPIC);
  return dir;
}

/**
 * EN: Commits one file of work in a bolt worktree, optionally with a fixed committer date.
 * RU: Коммитит один рабочий файл в worktree болта, при необходимости с фиксированной датой коммиттера.
 */
export function commitWork(dir: string, id: string, date?: string): void {
  writeFiles(dir, { [`src/${id}/work.txt`]: `${id}\n` });
  gitSync(dir, "add", "-A");
  const env =
    date === undefined
      ? {}
      : { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date };
  gitSyncEnv(dir, env, "commit", "-q", "-m", `feat(${UNIT}): work of ${id}`);
}

/**
 * EN: Integrates `bolt/<id>` into `TOPIC` with the integration subject and the `Bolt:`/`Intent:` trailers.
 * RU: Интегрирует `bolt/<id>` в `TOPIC` с заголовком интеграции и трейлерами `Bolt:`/`Intent:`.
 */
export function integrateBolt(repo: string, id: string): void {
  gitSync(
    repo,
    "merge",
    "-q",
    "--no-ff",
    "-m",
    `merge(${INTENT}): integrate bolt ${id}`,
    "-m",
    `Bolt: ${id}\nIntent: ${INTENT}`,
    `refs/heads/bolt/${id}`,
  );
}

/**
 * EN: Paths of `git worktree list --porcelain`.
 * RU: Пути из `git worktree list --porcelain`.
 */
export function worktreePaths(repo: string): string[] {
  return gitSync(repo, "worktree", "list", "--porcelain")
    .split("\n")
    .filter((line) => line.startsWith("worktree "))
    .map((line) => line.slice("worktree ".length));
}

/**
 * EN: Names of the local branches `bolt/*`.
 * RU: Имена локальных веток `bolt/*`.
 */
export function boltBranches(repo: string): string[] {
  const out = gitSync(
    repo,
    "branch",
    "--list",
    "bolt/*",
    "--format=%(refname:short)",
  );
  return out === "" ? [] : out.split("\n");
}
