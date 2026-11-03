// EN: Helpers of the aidlc-metrics tests: fixture repositories with intents, bolts and merge history, and a runner.
// EN: Excluded from the build and from coverage.
// RU: Помощники тестов aidlc-metrics: репозитории-фикстуры с интентами, болтами и историей слияний, и запуск CLI.
// RU: Исключены из сборки и покрытия.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect } from "vitest";
import { serializeRunRecord, validateRunRecord } from "../models/runs/log.js";
import type { Executor } from "../models/runs/types.js";
import { gitSync, makeTempDir, writeFiles } from "../shared/test-helpers.js";
import { runMetricsCli } from "./cli/main.js";
import type { Metric, MetricSet } from "./types.js";

export {
  cleanupTempDirs,
  gitSync,
  makeTempDir,
  writeFiles,
} from "../shared/test-helpers.js";

// EN: Clock injected into every run; `generated_at` must name this instant.
// RU: Часы, подставляемые в каждый запуск; `generated_at` должен называть этот момент.
export const FIXED_NOW = new Date("2026-10-19T12:00:00.000Z");

// EN: Intent with a `git:` block, two bolts and git events tables.
// RU: Интент с блоком `git:`, двумя болтами и таблицами событий git.
export const FX_INTENT = "fx-intent-0000aaaa";
export const FX_UNIT = "fx-unit";
export const FX_TOPIC = "fx/topic";
export const FX_INCEPTION_BRANCH = "fx/topic--inception--fx-intent-0000aaaa";
export const FX_OPERATIONS_BRANCH = "fx/topic--operations--fx-intent-0000aaaa";
export const FX_ALPHA = "fx-unit-alpha-0000aaaa";
export const FX_BETA = "fx-unit-beta-0000aaaa";
export const FX_ALPHA_BRANCH =
  "fx/topic--construction--fx-unit-alpha--fx-intent-0000aaaa";
export const FX_BETA_BRANCH =
  "fx/topic--construction--fx-unit-beta--fx-intent-0000aaaa";
export const FX_TOPIC_WORKTREE = "/work/fx-topic";
export const FX_INCEPTION_WORKTREE =
  "/work/fx-topic-inception-fx-intent-0000aaaa";
export const FX_ALPHA_WORKTREE =
  "/work/fx-topic-construction-fx-unit-alpha-fx-intent-0000aaaa";
export const FX_BETA_WORKTREE =
  "/work/fx-topic-construction-fx-unit-beta-fx-intent-0000aaaa";

// EN: Second intent whose integration is merged into the topic through `dev`.
// RU: Второй интент, чья интеграция попадает в topic через `dev`.
export const FX_OTHER = "fx-other-0000bbbb";
export const FX_GAMMA = "fx-misc-gamma-0000bbbb";
export const FX_GAMMA_BRANCH =
  "fx/other--construction--fx-misc-gamma--fx-other-0000bbbb";

// EN: Legacy intent without `git:` block and git events tables (shape of `model-selection`).
// RU: Унаследованный интент без блока `git:` и таблиц событий git (форма `model-selection`).
export const FX_LEGACY = "fx-legacy";
export const FX_LEGACY_TOPIC = "fx/legacy";
export const FX_CORE_ONE = "fx-core-one";
export const FX_CORE_TWO = "fx-core-two";
export const FX_CORE_ONE_BRANCH =
  "fx/legacy--construction--fx-core-one--fx-legacy";
export const FX_CORE_TWO_BRANCH =
  "fx/legacy--construction--fx-core-two--fx-legacy";

// EN: Intent with three bolts A 10:00-12:00, B 11:00-13:00, C 14:00-15:00 and no merges.
// RU: Интент с тремя болтами A 10:00-12:00, B 11:00-13:00, C 14:00-15:00 и без слияний.
export const FX_EXEC = "fx-exec-0000dddd";
export const FX_EXEC_A = "fx-exec-a-0000dddd";
export const FX_EXEC_B = "fx-exec-b-0000dddd";
export const FX_EXEC_C = "fx-exec-c-0000dddd";

const SHA_A = "a".repeat(40);
const SHA_B = "b".repeat(40);
const SHA_C = "c".repeat(40);

export interface CliRun {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
}

/**
 * EN: Runs `aidlc-metrics` in process with `cwd` and the fixed clock; captures both streams.
 * RU: Запускает `aidlc-metrics` в процессе с `cwd` и фиксированными часами; перехватывает оба потока.
 */
export async function runMetrics(
  cwd: string,
  argv: readonly string[],
  now: Date = FIXED_NOW,
): Promise<CliRun> {
  let stdout = "";
  let stderr = "";
  const code = await runMetricsCli(
    argv,
    {
      stdout: (text) => {
        stdout += text;
      },
      stderr: (text) => {
        stderr += text;
      },
      env: {},
      cwd,
    },
    { now: () => new Date(now.getTime()) },
  );
  return { code, stdout, stderr };
}

/**
 * EN: Runs a `--json` command, requires exit 0 and returns the parsed metric set.
 * RU: Запускает команду с `--json`, требует код 0 и возвращает разобранный набор метрик.
 */
export async function runJson(
  cwd: string,
  argv: readonly string[],
  now: Date = FIXED_NOW,
): Promise<MetricSet> {
  const run = await runMetrics(cwd, [...argv, "--json"], now);
  expect(run.code, run.stderr).toBe(0);
  return JSON.parse(run.stdout) as MetricSet;
}

/**
 * EN: The metric named `name`; the test fails with an assertion when it is absent.
 * RU: Метрика с именем `name`; при ее отсутствии тест падает на утверждении.
 */
export function metricOf(metrics: readonly Metric[], name: string): Metric {
  const found = metrics.find((metric) => metric.name === name);
  if (found === undefined) {
    return expect.fail(`metric ${name} is missing`);
  }
  return found;
}

/**
 * EN: Value of an `ok` metric; the test fails with an assertion when the metric is unavailable.
 * RU: Значение метрики `ok`; если метрика недоступна, тест падает на утверждении.
 */
export function okValue(metrics: readonly Metric[], name: string): unknown {
  const metric = metricOf(metrics, name);
  expect(metric.status, `${name}: ${String(metric.reason)}`).toBe("ok");
  expect(metric.reason, name).toBeNull();
  return metric.value;
}

// EN: Object without the zero entries, for counts per key where absent and zero keys mean the same.
// RU: Объект без нулевых значений, для счетчиков по ключам, где отсутствие ключа и ноль равнозначны.
export function nonZero(value: unknown): Record<string, number> {
  expect(typeof value, "counts object").toBe("object");
  const result: Record<string, number> = {};
  for (const [key, count] of Object.entries(value as Record<string, number>)) {
    if (count !== 0) {
      result[key] = count;
    }
  }
  return result;
}

// EN: Copy without `generated_at` at the top level and in every set.
// RU: Копия без `generated_at` на верхнем уровне и в каждом наборе.
export function withoutGeneratedAt(value: unknown): unknown {
  const copy = JSON.parse(JSON.stringify(value)) as Record<string, unknown>;
  delete copy["generated_at"];
  const sets = copy["sets"];
  if (Array.isArray(sets)) {
    for (const set of sets as Record<string, unknown>[]) {
      delete set["generated_at"];
    }
  }
  return copy;
}

// EN: State of the repository that a read-only command must leave unchanged.
// RU: Состояние репозитория, которое команда только для чтения не должна менять.
export function repositoryState(root: string): readonly string[] {
  return [
    gitSync(root, "status", "--porcelain", "--untracked-files=all"),
    gitSync(root, "for-each-ref"),
    gitSync(root, "worktree", "list", "--porcelain"),
  ];
}

export interface GitBlockSpec {
  readonly topic_branch: string;
  readonly base_branch: string;
  readonly topic_worktree: string;
  readonly inception_branch: string | null;
  readonly operations_branch: string | null;
}

/**
 * EN: `requirements.md` of an intent with an optional `git:` block.
 * RU: `requirements.md` интента с необязательным блоком `git:`.
 */
export function requirementsMd(
  intent: string,
  git: GitBlockSpec | null,
): string {
  const lines = [
    "---",
    `intent: ${intent}`,
    "phase: construction",
    "status: in-progress",
    "created: 2026-10-01T09:00:00.000Z",
  ];
  if (git !== null) {
    lines.push(
      "git:",
      `  topic_branch: ${git.topic_branch}`,
      `  base_branch: ${git.base_branch}`,
      `  topic_worktree: ${git.topic_worktree}`,
      `  inception_branch: ${git.inception_branch ?? "null"}`,
      `  operations_branch: ${git.operations_branch ?? "null"}`,
      "  inception_integrated_commit: null",
    );
  }
  lines.push("---", "", `# Requirements: ${intent}`, "");
  return `${lines.join("\n")}\n`;
}

export interface BoltSpec {
  readonly id: string;
  readonly unit: string;
  readonly intent: string;
  /** EN: Default `complete`. RU: По умолчанию `complete`. */
  readonly status?: string;
  /** EN: Raw YAML scalar; `undefined` omits the key. RU: Сырое значение YAML; `undefined` опускает ключ. */
  readonly started?: string;
  readonly completed?: string;
  readonly workBranch?: string;
  readonly git?: { readonly branch?: string; readonly worktree?: string };
}

/**
 * EN: `bolt.md` with the given frontmatter fields.
 * RU: `bolt.md` с заданными полями frontmatter.
 */
export function boltMd(spec: BoltSpec): string {
  const lines = [
    "---",
    `id: ${spec.id}`,
    `unit: ${spec.unit}`,
    `intent: ${spec.intent}`,
    "type: simple-construction-bolt",
    `status: ${spec.status ?? "complete"}`,
    "stories: []",
    "created: 2026-10-01T09:00:00.000Z",
  ];
  if (spec.started !== undefined) {
    lines.push(`started: ${spec.started}`);
  }
  if (spec.completed !== undefined) {
    lines.push(`completed: ${spec.completed}`);
  }
  if (spec.workBranch !== undefined) {
    lines.push(`work_branch: ${spec.workBranch}`);
  }
  if (spec.git !== undefined) {
    lines.push("git:", "  provider: orca");
    if (spec.git.branch !== undefined) {
      lines.push(`  branch: ${spec.git.branch}`);
    }
    if (spec.git.worktree !== undefined) {
      lines.push(`  worktree: ${spec.git.worktree}`);
    }
    lines.push("  base_commit: null", "  integrated_commit: null");
  }
  lines.push("---", "", `# Bolt: ${spec.id}`, "");
  return `${lines.join("\n")}\n`;
}

export interface GitEventRow {
  readonly timestamp: string;
  readonly event: string;
  readonly branch: string;
  readonly worktree: string;
  readonly commit: string;
}

/**
 * EN: Log file with a git events table (`| Timestamp | Event | Branch | Worktree | Commit |`).
 * RU: Файл журнала с таблицей событий git (`| Timestamp | Event | Branch | Worktree | Commit |`).
 */
export function gitEventsLog(
  title: string,
  rows: readonly GitEventRow[],
): string {
  return [
    `# ${title}`,
    "",
    "## Git events",
    "",
    "| Timestamp | Event | Branch | Worktree | Commit |",
    "|-----------|-------|--------|----------|--------|",
    ...rows.map(
      (row) =>
        `| ${row.timestamp} | ${row.event} | ${row.branch} | ${row.worktree} | ${row.commit} |`,
    ),
    "",
    "## Notes",
    "",
    "None.",
    "",
  ].join("\n");
}

export const intentPath = (intent: string, file: string): string =>
  `memory-bank/intents/${intent}/${file}`;

export const boltPath = (bolt: string, file = "bolt.md"): string =>
  `memory-bank/bolts/${bolt}/${file}`;

/**
 * EN: One valid run record line (`aidlc-model-run/v1`) of a bolt or of an intent.
 * RU: Одна корректная строка записи запуска (`aidlc-model-run/v1`) болта или интента.
 */
export function runRecordLine(
  target: { readonly bolt: string } | { readonly intent: string },
  executor: Executor,
  ts = "2026-10-11T10:00:00Z",
): string {
  const raw = {
    ts,
    stage: "verify.implementer",
    bolt: "bolt" in target ? target.bolt : null,
    intent: "intent" in target ? target.intent : null,
    client: null,
    executor,
    tier: "standard",
    model: "model-a",
    observed_model: null,
    effort: "medium",
    complexity: { level: "medium", source: "rubric" },
    provenance: { tier: "catalogue", effort: "tier_effort", model: "profile" },
    notes: [],
    outcome: "completed",
    gate: null,
    failure: null,
    usage: { input_tokens: 10, output_tokens: 20 },
    cost_usd: null,
  };
  const checked = validateRunRecord(raw);
  if (!checked.ok) {
    return expect.fail(
      `invalid run record fixture: ${JSON.stringify(checked.issues)}`,
    );
  }
  return serializeRunRecord(checked.value);
}

export interface QuestionLine {
  readonly id: string;
  /** EN: `null` for a question without a kind. RU: `null` для вопроса без вида. */
  readonly kind: string | null;
  readonly asked_at: string;
  readonly shown_at?: string;
  readonly answered_at?: string;
}

// EN: Lines of one question in the shape the question commands append: a `question` line with `asked_at`, then a
// EN: `shown` line and an `answered` line with `at` when the question has these times. The lines are joined with `\n`.
// RU: Строки одного вопроса в форме, которую дописывают команды вопросов: строка `question` с `asked_at`, затем
// RU: строка `shown` и строка `answered` с `at`, если у вопроса есть эти времена. Строки соединены через `\n`.
export function questionLine(question: QuestionLine): string {
  const lines = [
    JSON.stringify({
      v: 1,
      type: "question",
      id: question.id,
      intent: "fx-q-0000abcd",
      kind: question.kind,
      bolt: "fx-q-a-0000abcd",
      stage: "plan",
      question: "Approve the plan?",
      options: ["approve", "reject"],
      recommendation: "approve",
      asked_at: question.asked_at,
      source: { backend: "session", ref: null },
    }),
  ];
  if (question.shown_at !== undefined) {
    lines.push(
      JSON.stringify({
        v: 1,
        type: "shown",
        id: question.id,
        at: question.shown_at,
      }),
    );
  }
  if (question.answered_at !== undefined) {
    lines.push(
      JSON.stringify({
        v: 1,
        type: "answered",
        id: question.id,
        at: question.answered_at,
        option: "approve",
        text: null,
        decided_by: "human",
        level: "supervised",
        rule: "human",
        approver: "Developer",
      }),
    );
  }
  return lines.join("\n");
}

// EN: One decision line of `events.jsonl`.
// RU: Одна строка решения в `events.jsonl`.
export function decisionLine(
  id: string,
  decidedBy: "human" | "coordinator",
  level: "supervised" | "assisted" | "autonomous",
): string {
  return JSON.stringify({
    v: 1,
    type: "decision",
    id,
    kind: "checkpoint",
    decided_by: decidedBy,
    level,
    rule: `${level}.checkpoint`,
    approver: "Developer",
    at: "2026-10-11T10:05:00Z",
  });
}

let changeCounter = 0;

/**
 * EN: Creates a repository on branch `dev` with one commit that holds `files`.
 * RU: Создает репозиторий на ветке `dev` с одним коммитом, содержащим `files`.
 */
export function makeMinimalRepo(files: Record<string, string>): string {
  const root = makeTempDir("aidlc-metrics-");
  gitSync(root, "init", "-q", "-b", "dev");
  gitSync(root, "config", "commit.gpgsign", "false");
  gitSync(root, "config", "core.autocrlf", "false");
  writeFiles(root, { "README.md": "fixture\n", ...files });
  gitSync(root, "add", "-A");
  gitSync(root, "commit", "-q", "-m", "chore: initialise repository");
  return root;
}

/**
 * EN: Commits a new file with the given subject; returns the commit id.
 * RU: Коммитит новый файл с заданной темой; возвращает идентификатор коммита.
 */
export function commitChange(root: string, subject: string): string {
  changeCounter += 1;
  writeFiles(root, {
    [`changes/change-${String(changeCounter)}.txt`]: `${subject}\n`,
  });
  gitSync(root, "add", "-A");
  gitSync(root, "commit", "-q", "-m", subject);
  return gitSync(root, "rev-parse", "HEAD");
}

/**
 * EN: Commits the given files with the given subject; returns the commit id.
 * RU: Коммитит заданные файлы с заданной темой; возвращает идентификатор коммита.
 */
export function commitFiles(
  root: string,
  files: Record<string, string>,
  subject: string,
): string {
  writeFiles(root, files);
  gitSync(root, "add", "-A");
  gitSync(root, "commit", "-q", "-m", subject);
  return gitSync(root, "rev-parse", "HEAD");
}

/**
 * EN: Merges `branch` into the current branch with a merge commit and the given subject; returns the merge id.
 * RU: Сливает `branch` в текущую ветку коммитом слияния с заданной темой; возвращает идентификатор слияния.
 */
export function mergeNoFf(
  root: string,
  branch: string,
  subject: string,
): string {
  gitSync(root, "merge", "-q", "--no-ff", "-m", subject, branch);
  return gitSync(root, "rev-parse", "HEAD");
}

const checkout = (root: string, branch: string): void => {
  gitSync(root, "checkout", "-q", branch);
};

const branchOff = (root: string, branch: string): void => {
  gitSync(root, "checkout", "-q", "-b", branch);
};

// EN: Sources that name the branch of bolt beta.
// RU: Источники, называющие ветку болта beta.
export interface BetaSources {
  readonly workBranch: boolean;
  readonly gitBranch: boolean;
  readonly gitEvents: boolean;
}

export interface FixtureOptions {
  /** EN: `operations_branch` of the `git:` block; default `null`. RU: `operations_branch` блока `git:`; по умолчанию `null`. */
  readonly operationsBranch?: string | null;
  /** EN: Sources of the beta branch; default all three. RU: Источники ветки beta; по умолчанию все три. */
  readonly beta?: BetaSources;
  /** EN: Adds `merge(<intent>): integrate plan of bolt <beta>`. RU: Добавляет `merge(<intent>): integrate plan of bolt <beta>`. */
  readonly planMerge?: boolean;
  /** EN: Keeps the bolt branches after their integration. RU: Сохраняет ветки болтов после интеграции. */
  readonly keepBoltBranches?: boolean;
}

export interface FixtureRepo {
  readonly root: string;
  /** EN: Record commit of the inception integration. RU: Коммит записи интеграции inception. */
  readonly inceptionRecord: string;
  /** EN: Record commit of the beta integration. RU: Коммит записи интеграции beta. */
  readonly betaRecord: string;
  /** EN: PR merge commit, `HEAD` of `dev`. RU: Коммит слияния PR, `HEAD` ветки `dev`. */
  readonly head: string;
}

// EN: Memory-bank files of all fixture intents.
// RU: Файлы memory-bank всех интентов фикстуры.
export function fixtureFiles(
  options: FixtureOptions = {},
): Record<string, string> {
  const beta = options.beta ?? {
    workBranch: true,
    gitBranch: true,
    gitEvents: true,
  };
  const constructionRows: GitEventRow[] = [
    {
      timestamp: "2026-10-11T10:00:00Z",
      event: "branch-created",
      branch: FX_ALPHA_BRANCH,
      worktree: FX_ALPHA_WORKTREE,
      commit: SHA_A,
    },
    {
      timestamp: "2026-10-11T11:00:00Z",
      event: "bolt-integrated",
      branch: FX_ALPHA_BRANCH,
      worktree: FX_ALPHA_WORKTREE,
      commit: SHA_B,
    },
  ];
  if (beta.gitEvents) {
    constructionRows.push(
      {
        timestamp: "2026-10-11T12:00:00Z",
        event: "branch-created",
        branch: FX_BETA_BRANCH,
        worktree: FX_BETA_WORKTREE,
        commit: SHA_B,
      },
      {
        timestamp: "2026-10-11T13:00:00Z",
        event: "bolt-integrated",
        branch: FX_BETA_BRANCH,
        worktree: FX_BETA_WORKTREE,
        commit: SHA_C,
      },
    );
  }
  return {
    [intentPath(FX_INTENT, "requirements.md")]: requirementsMd(FX_INTENT, {
      topic_branch: FX_TOPIC,
      base_branch: "dev",
      topic_worktree: FX_TOPIC_WORKTREE,
      inception_branch: FX_INCEPTION_BRANCH,
      operations_branch: options.operationsBranch ?? null,
    }),
    [intentPath(FX_INTENT, "inception-log.md")]: gitEventsLog("Inception Log", [
      {
        timestamp: "2026-10-11T09:30:00Z",
        event: "stage-integrated",
        branch: FX_INCEPTION_BRANCH,
        worktree: FX_INCEPTION_WORKTREE,
        commit: SHA_A,
      },
    ]),
    [intentPath(FX_INTENT, `units/${FX_UNIT}/construction-log.md`)]:
      gitEventsLog("Construction Log", constructionRows),
    [boltPath(FX_ALPHA)]: boltMd({
      id: FX_ALPHA,
      unit: FX_UNIT,
      intent: FX_INTENT,
      started: "2026-10-11T10:00:00.000Z",
      completed: '"2026-10-11T11:00:00Z"',
      workBranch: FX_ALPHA_BRANCH,
      git: { branch: FX_ALPHA_BRANCH, worktree: FX_ALPHA_WORKTREE },
    }),
    [boltPath(FX_BETA)]: boltMd({
      id: FX_BETA,
      unit: FX_UNIT,
      intent: FX_INTENT,
      started: "2026-10-11T12:00:00.000Z",
      completed: '"2026-10-11T13:00:00Z"',
      ...(beta.workBranch ? { workBranch: FX_BETA_BRANCH } : {}),
      ...(beta.gitBranch
        ? { git: { branch: FX_BETA_BRANCH, worktree: FX_BETA_WORKTREE } }
        : {}),
    }),
    [intentPath(FX_OTHER, "requirements.md")]: requirementsMd(FX_OTHER, {
      topic_branch: "fx/other",
      base_branch: "dev",
      topic_worktree: "/work/fx-other",
      inception_branch: null,
      operations_branch: null,
    }),
    [boltPath(FX_GAMMA)]: boltMd({
      id: FX_GAMMA,
      unit: "fx-misc",
      intent: FX_OTHER,
      started: "2026-10-11T10:00:00.000Z",
      completed: '"2026-10-11T10:30:00Z"',
      workBranch: FX_GAMMA_BRANCH,
      git: { branch: FX_GAMMA_BRANCH, worktree: "/work/fx-other-gamma" },
    }),
    [intentPath(FX_LEGACY, "requirements.md")]: requirementsMd(FX_LEGACY, null),
    [intentPath(FX_LEGACY, "inception-log.md")]:
      "# Inception Log\n\nNo git events.\n",
    [boltPath(FX_CORE_ONE)]: boltMd({
      id: FX_CORE_ONE,
      unit: "fx-core",
      intent: FX_LEGACY,
      started: "2026-10-05T10:00:00.000Z",
      completed: '"2026-10-05T11:00:00Z"',
      workBranch: FX_CORE_ONE_BRANCH,
    }),
    [boltPath(FX_CORE_TWO)]: boltMd({
      id: FX_CORE_TWO,
      unit: "fx-core",
      intent: FX_LEGACY,
      started: "2026-10-05T12:00:00.000Z",
      completed: '"2026-10-05T13:00:00Z"',
      workBranch: FX_CORE_TWO_BRANCH,
    }),
    ...execIntentFiles(FX_EXEC, [
      { id: FX_EXEC_A, started: "10:00", completed: "12:00" },
      { id: FX_EXEC_B, started: "11:00", completed: "13:00" },
      { id: FX_EXEC_C, started: "14:00", completed: "15:00" },
    ]),
  };
}

export interface ExecBoltSpec {
  readonly id: string;
  /** EN: `HH:MM` on 2026-10-11 UTC; `null` omits the key. RU: `HH:MM` 2026-10-11 UTC; `null` опускает ключ. */
  readonly started: string | null;
  readonly completed: string | null;
  readonly status?: string;
}

/**
 * EN: Files of an intent without `git:` block whose bolts carry `started`/`completed` on 2026-10-11 (UTC), both
 * EN: timestamp forms: unquoted with milliseconds and quoted without.
 * RU: Файлы интента без блока `git:`, болты которого имеют `started`/`completed` 2026-10-11 (UTC), в обеих формах
 * RU: времени: без кавычек с миллисекундами и в кавычках без них.
 */
export function execIntentFiles(
  intent: string,
  bolts: readonly ExecBoltSpec[],
): Record<string, string> {
  const files: Record<string, string> = {
    [intentPath(intent, "requirements.md")]: requirementsMd(intent, null),
  };
  for (const bolt of bolts) {
    files[boltPath(bolt.id)] = boltMd({
      id: bolt.id,
      unit: "fx-exec",
      intent,
      ...(bolt.status === undefined ? {} : { status: bolt.status }),
      ...(bolt.started === null
        ? {}
        : { started: `2026-10-11T${bolt.started}:00.000Z` }),
      ...(bolt.completed === null
        ? {}
        : { completed: `"2026-10-11T${bolt.completed}:00Z"` }),
      workBranch: `fx/exec--construction--${bolt.id}--${intent}`,
    });
  }
  return files;
}

/**
 * EN: Fixture repository with the history of the stories:
 * EN: legacy intent `fx-legacy` (integrate 2, sync 4, PR 1, no record commits) on `dev`, then intent
 * EN: `fx-intent-0000aaaa` on `fx/topic` (integrate stage inception, integrate bolt x2, three record commits, merge dev
 * EN: into topic x2, PR #1) with intent `fx-other-0000bbbb` integrated on `dev` in between.
 * RU: Репозиторий-фикстура с историей из историй:
 * RU: унаследованный интент `fx-legacy` (integrate 2, sync 4, PR 1, без record-коммитов) на `dev`, затем интент
 * RU: `fx-intent-0000aaaa` на `fx/topic` (integrate stage inception, integrate bolt x2, три record-коммита, merge dev
 * RU: into topic x2, PR #1), а между ними интент `fx-other-0000bbbb`, интегрированный на `dev`.
 */
export function makeFixtureRepo(options: FixtureOptions = {}): FixtureRepo {
  const root = makeMinimalRepo(fixtureFiles(options));

  // EN: Legacy intent: merges of model-selection shape, no record commits.
  // RU: Унаследованный интент: слияния формы model-selection, без record-коммитов.
  branchOff(root, FX_LEGACY_TOPIC);
  branchOff(root, FX_CORE_ONE_BRANCH);
  commitChange(root, "feat(fx-core): add the first module");
  checkout(root, FX_LEGACY_TOPIC);
  mergeNoFf(
    root,
    FX_CORE_ONE_BRANCH,
    `merge(${FX_LEGACY}): integrate bolt ${FX_CORE_ONE}`,
  );
  branchOff(root, FX_CORE_TWO_BRANCH);
  commitChange(root, "feat(fx-core): add the second module");
  checkout(root, "dev");
  commitChange(root, "fix(base): correct the upstream parser");
  checkout(root, FX_LEGACY_TOPIC);
  mergeNoFf(
    root,
    "dev",
    `merge(${FX_LEGACY}): integrate dev with the upstream parser fix`,
  );
  checkout(root, FX_CORE_TWO_BRANCH);
  mergeNoFf(
    root,
    FX_LEGACY_TOPIC,
    `merge(${FX_LEGACY}): integrate ${FX_LEGACY_TOPIC} with bolt ${FX_CORE_TWO}`,
  );
  checkout(root, FX_LEGACY_TOPIC);
  commitChange(root, "docs(fx-core): describe the second module");
  checkout(root, FX_CORE_TWO_BRANCH);
  mergeNoFf(
    root,
    FX_LEGACY_TOPIC,
    `Merge branch '${FX_LEGACY_TOPIC}' into ${FX_CORE_TWO_BRANCH}`,
  );
  checkout(root, FX_LEGACY_TOPIC);
  commitChange(root, "docs(fx-core): describe the release");
  checkout(root, FX_CORE_TWO_BRANCH);
  mergeNoFf(
    root,
    FX_LEGACY_TOPIC,
    `merge(${FX_LEGACY}): integrate topic into bolt ${FX_CORE_TWO}`,
  );
  checkout(root, FX_LEGACY_TOPIC);
  mergeNoFf(
    root,
    FX_CORE_TWO_BRANCH,
    `merge(${FX_LEGACY}): integrate bolt ${FX_CORE_TWO}`,
  );
  checkout(root, "dev");
  mergeNoFf(
    root,
    FX_LEGACY_TOPIC,
    `Merge pull request #2 from owner/${FX_LEGACY_TOPIC}`,
  );
  gitSync(
    root,
    "branch",
    "-q",
    "-D",
    FX_CORE_ONE_BRANCH,
    FX_CORE_TWO_BRANCH,
    FX_LEGACY_TOPIC,
  );

  // EN: Intent with a `git:` block: stage inception, two bolts, two syncs with dev and the PR.
  // RU: Интент с блоком `git:`: стадия inception, два болта, две синхронизации с dev и PR.
  branchOff(root, FX_TOPIC);
  branchOff(root, FX_INCEPTION_BRANCH);
  commitChange(
    root,
    `docs(${FX_INTENT}): create intent with requirements and units`,
  );
  checkout(root, FX_TOPIC);
  mergeNoFf(
    root,
    FX_INCEPTION_BRANCH,
    `merge(${FX_INTENT}): integrate stage inception`,
  );
  const inceptionRecord = commitChange(
    root,
    `docs(${FX_INTENT}): record integration of stage inception`,
  );
  branchOff(root, FX_ALPHA_BRANCH);
  commitChange(root, `docs(${FX_UNIT}): record stage plan of bolt ${FX_ALPHA}`);
  commitChange(root, `feat(${FX_UNIT}): add alpha`);
  checkout(root, FX_TOPIC);
  mergeNoFf(
    root,
    FX_ALPHA_BRANCH,
    `merge(${FX_INTENT}): integrate bolt ${FX_ALPHA}`,
  );
  commitChange(
    root,
    `docs(${FX_UNIT}): record integration of bolt ${FX_ALPHA}`,
  );
  if (options.planMerge === true) {
    branchOff(root, "fx-plan");
    commitChange(root, `docs(${FX_UNIT}): plan bolt ${FX_BETA}`);
    checkout(root, FX_TOPIC);
    mergeNoFf(
      root,
      "fx-plan",
      `merge(${FX_INTENT}): integrate plan of bolt ${FX_BETA}`,
    );
    gitSync(root, "branch", "-q", "-D", "fx-plan");
  }
  branchOff(root, FX_BETA_BRANCH);
  commitChange(root, `feat(${FX_UNIT}): add beta`);
  commitChange(root, `docs(${FX_UNIT}): complete bolt ${FX_BETA}`);
  checkout(root, FX_TOPIC);
  mergeNoFf(
    root,
    FX_BETA_BRANCH,
    `merge(${FX_INTENT}): integrate bolt ${FX_BETA}`,
  );
  const betaRecord = commitChange(
    root,
    `docs(${FX_UNIT}): record integration of bolt ${FX_BETA}`,
  );

  // EN: Another intent integrates on dev; its commits reach the topic through the sync merges.
  // RU: Другой интент интегрируется на dev; его коммиты попадают в topic через слияния синхронизации.
  checkout(root, "dev");
  branchOff(root, FX_GAMMA_BRANCH);
  commitChange(root, "feat(fx-misc): add gamma");
  checkout(root, "dev");
  mergeNoFf(
    root,
    FX_GAMMA_BRANCH,
    `merge(${FX_OTHER}): integrate bolt ${FX_GAMMA}`,
  );
  commitChange(root, `docs(fx-misc): record integration of bolt ${FX_GAMMA}`);
  checkout(root, FX_TOPIC);
  mergeNoFf(root, "dev", `merge(${FX_INTENT}): merge dev into ${FX_TOPIC}`);
  checkout(root, "dev");
  commitChange(root, "fix(core): correct the upstream reader");
  checkout(root, FX_TOPIC);
  mergeNoFf(root, "dev", `merge(${FX_INTENT}): merge dev into ${FX_TOPIC}`);
  checkout(root, "dev");
  const head = mergeNoFf(
    root,
    FX_TOPIC,
    `Merge pull request #1 from owner/${FX_TOPIC}`,
  );

  const deleted = [FX_INCEPTION_BRANCH, FX_GAMMA_BRANCH];
  if (options.keepBoltBranches !== true) {
    deleted.push(FX_ALPHA_BRANCH, FX_BETA_BRANCH);
  }
  gitSync(root, "branch", "-q", "-D", ...deleted);
  return { root, inceptionRecord, betaRecord, head };
}

// EN: Text of a file of the root.
// RU: Текст файла корня.
export function readIn(root: string, relative: string): string {
  return readFileSync(join(root, relative), "utf8");
}
