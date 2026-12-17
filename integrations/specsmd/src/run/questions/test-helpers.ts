// EN: Helpers shared by the tests of the question commands only; excluded from the build and from coverage.
// RU: Вспомогательные функции только для тестов команд вопросов; исключены из сборки и покрытия.
import {
  existsSync,
  mkdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { expect } from "vitest";
import {
  gitSync,
  makeExecutable,
  makeRepo,
  makeTempDir,
  PACKAGE_ROOT,
  writeFiles,
} from "../../shared/test-helpers.js";
import { runQuestionsCommand, type QuestionsResult } from "./commands.js";

export const INTENT = "demo-1a2b3c4d";
export const BOLT = "unit-a-plan-1a2b3c4d";
export const BOLT_B = "unit-b-api-1a2b3c4d";
export const BOLT_C = "unit-c-docs-1a2b3c4d";
export const STAGE = "plan";
export const NOW = "2026-10-20T15:00:00Z";
export const HUMAN = "Egor Morozov";
export const RUN = "run_0f1e2d3c4b5a";
export const COORDINATOR_HANDLE = "term_coordinator-1";
export const WORKER_HANDLE = "term_worker-1";

const FIXTURES = join(
  PACKAGE_ROOT,
  "testdata",
  "human-interface-questions-44ef99e2",
);
export const FAKE_ORCA_SCRIPT = join(FIXTURES, "fake-orca.mjs");
export const FAKE_NOTIFY_SCRIPT = join(FIXTURES, "fake-notify.mjs");

export type Json = Record<string, unknown>;
export type Env = Readonly<Record<string, string | undefined>>;

/**
 * EN: Time `seconds` after `NOW` in the seconds format `YYYY-MM-DDTHH:MM:SSZ`.
 * RU: Время через `seconds` секунд после `NOW` в формате `YYYY-MM-DDTHH:MM:SSZ`.
 */
export function at(seconds: number): string {
  return new Date(Date.parse(NOW) + seconds * 1000)
    .toISOString()
    .replace(/\.\d{3}Z$/, "Z");
}

/**
 * EN: Environment of a coordinator session outside Orca: only `PATH` and `HOME` of the test process.
 * RU: Окружение сессии координатора вне Orca: только `PATH` и `HOME` тестового процесса.
 */
export function baseEnv(extra: Env = {}): Env {
  return {
    PATH: process.env["PATH"] ?? "/usr/bin:/bin",
    HOME: process.env["HOME"],
    ...extra,
  };
}

export interface RootOptions {
  // EN: `default_level` of `memory-bank/autonomy.yaml`.
  // RU: `default_level` в `memory-bank/autonomy.yaml`.
  readonly level?: "supervised" | "assisted" | "autonomous";
  // EN: YAML text of the `notify:` block (indented), `null` for no block; notifications are disabled by default.
  // RU: YAML-текст блока `notify:` (с отступом), `null` - без блока; по умолчанию уведомления выключены.
  readonly notify?: string | null;
  readonly files?: Record<string, string>;
}

export function requirementsText(extra: readonly string[] = []): string {
  return [
    "---",
    `intent: ${INTENT}`,
    "phase: construction",
    ...extra,
    "---",
    "",
    "# Requirements",
    "",
  ].join("\n");
}

export function autonomyText(options: RootOptions = {}): string {
  const notify =
    options.notify === undefined ? "  enabled: false\n" : options.notify;
  return [
    "schema: aidlc-autonomy/v1",
    `default_level: ${options.level ?? "supervised"}`,
    notify === null ? "" : `notify:\n${notify}`,
  ].join("\n");
}

/**
 * EN: Writes the intent and the autonomy settings into `root`.
 * RU: Записывает намерение и настройки автономности в `root`.
 */
export function seedRoot(root: string, options: RootOptions = {}): string {
  writeFiles(root, {
    [`memory-bank/intents/${INTENT}/requirements.md`]: requirementsText(),
    "memory-bank/autonomy.yaml": autonomyText(options),
    ...(options.files ?? {}),
  });
  return root;
}

/**
 * EN: Coordinator work tree (plain directory) with the intent and the autonomy settings.
 * RU: Рабочее дерево координатора (обычный каталог) с намерением и настройками автономности.
 */
export function makeQuestionsRoot(options: RootOptions = {}): string {
  return seedRoot(makeTempDir("aidlc-questions-"), options);
}

/**
 * EN: Coordinator git repository with the intent and the autonomy settings committed, with a local identity.
 * RU: Git-репозиторий координатора с закоммиченными намерением и настройками автономности и локальной личностью.
 */
export function makeQuestionsRepo(options: RootOptions = {}): string {
  const root = makeRepo({
    [`memory-bank/intents/${INTENT}/requirements.md`]: requirementsText(),
    "memory-bank/autonomy.yaml": autonomyText(options),
    ...(options.files ?? {}),
  });
  gitSync(root, "config", "user.name", "Test");
  gitSync(root, "config", "user.email", "test@example.invalid");
  return root;
}

/**
 * EN: Adds a linked work tree on a new branch and returns its path.
 * RU: Добавляет связанное рабочее дерево на новой ветке и возвращает его путь.
 */
export function addWorktree(root: string, branch: string): string {
  const dir = join(makeTempDir("aidlc-bolt-wt-"), "wt");
  gitSync(root, "worktree", "add", "-q", "-b", branch, dir);
  return dir;
}

export function eventsFile(root: string, intent = INTENT): string {
  return join(root, "memory-bank", "intents", intent, "events.jsonl");
}

export function questionLine(fields: Json & { id: string }): Json {
  return {
    v: 1,
    type: "question",
    intent: INTENT,
    kind: "checkpoint",
    bolt: BOLT,
    stage: STAGE,
    question: "Approve the plan?",
    options: ["approve", "reject"],
    recommendation: "approve",
    asked_at: NOW,
    source: { backend: "session", ref: null },
    ...fields,
  };
}

export function shownLine(id: string, time: string): Json {
  return { v: 1, type: "shown", id, at: time };
}

export function answeredLine(id: string, time: string, extra: Json = {}): Json {
  return {
    v: 1,
    type: "answered",
    id,
    at: time,
    option: "approve",
    text: null,
    decided_by: "human",
    level: "supervised",
    rule: "human",
    approver: HUMAN,
    ...extra,
  };
}

export function deliveryLine(id: string, time: string, extra: Json = {}): Json {
  return {
    v: 1,
    type: "delivery",
    id,
    status: "failed",
    method: "reply",
    at: time,
    error: "orca unreachable",
    ...extra,
  };
}

/**
 * EN: Writes `events.jsonl` of the intent from records, one JSON line each.
 * RU: Записывает `events.jsonl` намерения из записей, по одной строке JSON на запись.
 */
export function writeLog(root: string, records: readonly Json[]): void {
  writeFileSync(
    eventsFile(root),
    records.map((record) => `${JSON.stringify(record)}\n`).join(""),
  );
}

export function rawLog(root: string, intent = INTENT): string {
  const path = eventsFile(root, intent);
  return existsSync(path) ? readFileSync(path, "utf8") : "";
}

/**
 * EN: Parsed lines of `events.jsonl`; empty when the file does not exist.
 * RU: Разобранные строки `events.jsonl`; пусто, если файла нет.
 */
export function readEvents(root: string, intent = INTENT): Json[] {
  return rawLog(root, intent)
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => JSON.parse(line) as Json);
}

export function eventsOfType(root: string, type: string): Json[] {
  return readEvents(root).filter((event) => event["type"] === type);
}

export interface RunOptions {
  readonly env?: Env;
  // EN: Time of the call; `"clock"` uses the real clock.
  // RU: Время вызова; `"clock"` - системные часы.
  readonly now?: string;
  readonly cwd?: string;
}

/**
 * EN: Runs one question command against `root`.
 * RU: Выполняет одну команду вопросов для `root`.
 */
export function run(
  root: string,
  argv: readonly string[],
  options: RunOptions = {},
): Promise<QuestionsResult> {
  const time = options.now ?? NOW;
  return runQuestionsCommand(argv, {
    root,
    env: options.env ?? baseEnv(),
    cwd: options.cwd ?? root,
    ...(time === "clock" ? {} : { now: () => new Date(Date.parse(time)) }),
  });
}

export function parseJson(result: QuestionsResult): Json {
  expect(result.exitCode, result.stderr).toBe(0);
  return JSON.parse(result.stdout) as Json;
}

/**
 * EN: Questions listed by `inbox --json`: the array itself or its `questions` key.
 * RU: Вопросы из вывода `inbox --json`: сам массив или его ключ `questions`.
 */
export function listed(result: QuestionsResult): Json[] {
  expect(result.exitCode, result.stderr).toBe(0);
  const value = JSON.parse(result.stdout) as unknown;
  if (Array.isArray(value)) {
    return value as Json[];
  }
  const questions = (value as Json)["questions"];
  expect(Array.isArray(questions), result.stdout).toBe(true);
  return questions as Json[];
}

export function askArgs(extra: readonly string[] = []): string[] {
  return [
    "ask",
    "--intent",
    INTENT,
    "--bolt",
    BOLT,
    "--stage",
    STAGE,
    "--kind",
    "checkpoint",
    "--question",
    "Approve the plan?",
    "--option",
    "approve",
    "--option",
    "reject",
    "--recommendation",
    "approve",
    ...extra,
  ];
}

/**
 * EN: Writes `run-state.json` of the intent with the given run entries.
 * RU: Записывает `run-state.json` намерения с заданными записями запусков.
 */
export function writeRunState(root: string, runs: readonly Json[]): void {
  writeFiles(root, {
    [`memory-bank/intents/${INTENT}/run-state.json`]: `${JSON.stringify({ schema: "aidlc-run-state/v1", runs }, null, 2)}\n`,
  });
}

export function runningEntry(extra: Json = {}): Json {
  return {
    bolt: BOLT,
    backend: "orca",
    status: "running",
    handle: "ctx_1",
    worktree: null,
    started: at(-3600),
    ended: null,
    ...extra,
  };
}

export function valueAfter(
  argv: readonly string[],
  flag: string,
): string | undefined {
  const index = argv.indexOf(flag);
  return index < 0 ? undefined : argv[index + 1];
}

function readCalls(path: string): string[][] {
  if (!existsSync(path)) {
    return [];
  }
  return readFileSync(path, "utf8")
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => (JSON.parse(line) as { argv: string[] }).argv);
}

const quote = (value: string): string => `'${value.split("'").join("'\\''")}'`;

function writeWrapper(
  path: string,
  script: string,
  vars: Readonly<Record<string, string>>,
): void {
  const exports = Object.entries(vars).map(
    ([name, value]) => `export ${name}=${quote(value)}`,
  );
  writeFileSync(
    path,
    [
      "#!/bin/sh",
      ...exports,
      `exec ${quote(process.execPath)} ${quote(script)} "$@"`,
      "",
    ].join("\n"),
  );
  makeExecutable(path);
}

// EN: One answer rule of the fake Orca (see `fake-orca.mjs`).
// RU: Одно правило ответа поддельной Orca (см. `fake-orca.mjs`).
export interface OrcaRule {
  readonly match: readonly string[];
  readonly has?: readonly string[];
  readonly lacks?: readonly string[];
  readonly times?: number;
  readonly delayMs?: number;
  readonly exitCode?: number;
  readonly stdout?: unknown;
  readonly stderr?: string;
}

export interface FakeOrca {
  // EN: Executable for `ORCA_CLI_COMMAND`.
  // RU: Исполняемый файл для `ORCA_CLI_COMMAND`.
  readonly command: string;
  readonly calls: () => string[][];
}

/**
 * EN: Fake Orca binary `<dir>/<name>` that records argv and answers from `rules`.
 * RU: Поддельный бинарный файл Orca `<dir>/<name>`, записывающий argv и отвечающий по `rules`.
 */
export function makeFakeOrca(
  rules: readonly OrcaRule[],
  options: { dir?: string; name?: string } = {},
): FakeOrca {
  const dir = options.dir ?? makeTempDir("aidlc-fake-orca-");
  const name = options.name ?? "orca-fake";
  const logPath = join(dir, `${name}.calls.jsonl`);
  const scenarioPath = join(dir, `${name}.scenario.json`);
  writeFileSync(scenarioPath, JSON.stringify({ rules }));
  const command = join(dir, name);
  writeWrapper(command, FAKE_ORCA_SCRIPT, {
    FAKE_ORCA_LOG: logPath,
    FAKE_ORCA_SCENARIO: scenarioPath,
  });
  return { command, calls: () => readCalls(logPath) };
}

export const FAKE_ORCA_REPLAY_SCRIPT = join(
  PACKAGE_ROOT,
  "testdata",
  "human-interface-question-path-93c27685",
  "fake-orca-replay.mjs",
);

/**
 * EN: Replay-checking fake Orca (`fake-orca-replay.mjs`): rejects a replay of `orchestration ask` under a used retry key
 * EN: with other parameters like Orca 1.4.230, otherwise answers from `rules`.
 * RU: Поддельная Orca с проверкой повторов (`fake-orca-replay.mjs`): отклоняет повтор `orchestration ask` с
 * RU: использованным ключом повтора и другими параметрами, как Orca 1.4.230, иначе отвечает по `rules`.
 */
export function makeReplayOrca(rules: readonly OrcaRule[]): FakeOrca {
  const dir = makeTempDir("aidlc-replay-orca-");
  const logPath = join(dir, "orca-replay.calls.jsonl");
  const scenarioPath = join(dir, "orca-replay.scenario.json");
  writeFileSync(scenarioPath, JSON.stringify({ rules }));
  const command = join(dir, "orca-replay");
  writeWrapper(command, FAKE_ORCA_REPLAY_SCRIPT, {
    FAKE_ORCA_LOG: logPath,
    FAKE_ORCA_SCENARIO: scenarioPath,
  });
  return { command, calls: () => readCalls(logPath) };
}

export const isCall = (argv: readonly string[], ...prefix: string[]): boolean =>
  prefix.every((token, index) => argv[index] === token);

export const ok = (result: unknown): Json => ({ ok: true, result });

export function batch(
  deliveryId: string | null,
  messages: readonly Json[],
): Json {
  return ok({
    runId: RUN,
    deliveryId,
    count: messages.length,
    timedOut: false,
    replayed: false,
    messages,
  });
}

export function questionBody(fields: Json & { id: string }): Json {
  return {
    schema: "aidlc-question/v1",
    intent: INTENT,
    kind: "checkpoint",
    bolt: BOLT,
    stage: STAGE,
    question: "Approve the plan?",
    options: ["approve", "reject"],
    recommendation: "approve",
    asked_at: at(-60),
    terminal: WORKER_HANDLE,
    ...fields,
  };
}

export function orcaMessage(
  id: string,
  type: string,
  body: string,
  extra: Json = {},
): Json {
  return {
    id,
    run_id: RUN,
    from_handle: "dispatch:ctx_1",
    to_handle: `run:${RUN}`,
    subject: type === "question" ? "Question" : type,
    body,
    type,
    thread_id: id,
    payload: JSON.stringify({ taskId: "task_1", dispatchId: "ctx_1" }),
    created_at: at(-60),
    ...extra,
  };
}

/**
 * EN: Rules a coordinator in Orca needs besides the ones of a test: run-show with `handle`, run-use, ack and an empty
 * EN: consuming check.
 * RU: Правила, нужные координатору в Orca помимо правил теста: run-show с `handle`, run-use, подтверждение и пустая
 * RU: потребляющая проверка.
 */
export function coordinatorRules(handle = COORDINATOR_HANDLE): OrcaRule[] {
  return [
    {
      match: ["orchestration", "run-show"],
      stdout: ok({
        run: { id: RUN, coordinator_handle: handle, consumer_generation: 1 },
      }),
    },
    { match: ["orchestration", "run-use"], stdout: ok({ run: { id: RUN } }) },
    {
      match: ["orchestration", "check"],
      has: ["--ack"],
      stdout: ok({ acknowledged: true }),
    },
    { match: ["orchestration", "check"], stdout: batch(null, []) },
  ];
}

export function coordinatorOrcaEnv(orca: FakeOrca, extra: Env = {}): Env {
  return baseEnv({
    ORCA_CLI_COMMAND: orca.command,
    ORCA_TERMINAL_HANDLE: COORDINATOR_HANDLE,
    ...extra,
  });
}

export function replyRule(
  asker = WORKER_HANDLE,
  extra: Partial<OrcaRule> = {},
): OrcaRule {
  return {
    match: ["orchestration", "reply"],
    stdout: ok({
      message: { id: "msg_reply_1", type: "status" },
      question: {
        message_id: "msg_q1",
        run_id: RUN,
        dispatch_id: "ctx_1",
        asker_handle: asker,
        status: "answered",
      },
      duplicate: false,
    }),
    ...extra,
  };
}

export function idleWaitRule(handle = WORKER_HANDLE): OrcaRule {
  return {
    match: ["terminal", "wait"],
    stdout: ok({
      wait: {
        handle,
        condition: "tui-idle",
        satisfied: true,
        status: "running",
      },
    }),
  };
}

export const blockedWaitRule: OrcaRule = {
  match: ["terminal", "wait"],
  exitCode: 1,
  stdout: { ok: false, error: { code: "timeout", message: "timeout" } },
};

export function sendRule(handle = WORKER_HANDLE): OrcaRule {
  return {
    match: ["terminal", "send"],
    stdout: ok({ send: { handle, accepted: true, bytesWritten: 80 } }),
  };
}

export interface FakeNotify {
  readonly command: string;
  readonly dir: string;
  readonly calls: () => string[][];
}

export interface NotifyBehaviour {
  readonly exitCode?: number;
  readonly sleepMs?: number;
  readonly stderr?: string;
  // EN: File name of the program in its directory (for example `notify-send`).
  // RU: Имя файла программы в ее каталоге (например, `notify-send`).
  readonly name?: string;
}

/**
 * EN: Fake notification program in a new directory that records its argv; the directory also links `git`.
 * RU: Поддельная программа уведомлений в новом каталоге, записывающая свой argv; в каталоге есть ссылка на `git`.
 */
export function makeFakeNotify(behaviour: NotifyBehaviour = {}): FakeNotify {
  const dir = makeTempDir("aidlc-fake-notify-");
  const logPath = join(dir, "notify.calls.jsonl");
  const command = join(dir, behaviour.name ?? "notify-fake");
  writeWrapper(command, FAKE_NOTIFY_SCRIPT, {
    FAKE_NOTIFY_LOG: logPath,
    FAKE_NOTIFY_EXIT: String(behaviour.exitCode ?? 0),
    FAKE_NOTIFY_SLEEP_MS: String(behaviour.sleepMs ?? 0),
    FAKE_NOTIFY_STDERR: behaviour.stderr ?? "",
  });
  linkGit(dir);
  return { command, dir, calls: () => readCalls(logPath) };
}

/**
 * EN: A directory for `PATH` that holds only a link to `git`.
 * RU: Каталог для `PATH`, в котором есть только ссылка на `git`.
 */
export function gitOnlyBin(): string {
  const dir = makeTempDir("aidlc-bin-");
  linkGit(dir);
  return dir;
}

function linkGit(dir: string): void {
  for (const candidate of ["/usr/bin/git", "/bin/git", "/usr/local/bin/git"]) {
    if (existsSync(candidate)) {
      symlinkSync(candidate, join(dir, "git"));
      return;
    }
  }
}

export function makeDir(path: string): void {
  mkdirSync(path, { recursive: true });
}
