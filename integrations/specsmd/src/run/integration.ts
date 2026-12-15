// EN: Integration of a finished run by `aidlc-run finish`: the bolt record completed and committed by the worker in the
// EN: bolt worktree is checked as data (no file of the bolt worktree runs), the bolt branch is merged with
// EN: `aidlc-git integrate` of the running toolkit from the topic worktree, the run is marked finished, the coordinator
// EN: events are committed on the topic branch and only then the run is marked integrated in `run-state.json`; a run that
// EN: was not merged stays active with the reason. Finishes of one topic worktree are serialized by a lock in its git
// EN: common dir. Every external step is a port.
// RU: Интеграция завершенного запуска командой `aidlc-run finish`: запись болта, завершенная и закоммиченная рабочим в
// RU: worktree болта, проверяется как данные (ни один файл worktree болта не запускается), ветка болта сливается через
// RU: `aidlc-git integrate` запущенного инструментария из worktree topic, запуск помечается завершенным, события
// RU: координатора коммитятся в ветку topic, и только затем запуск помечается интегрированным в `run-state.json`; не
// RU: слитый запуск остается активным с причиной. Завершения одного worktree topic выполняются последовательно под
// RU: блокировкой в его общем каталоге git. Каждый внешний шаг - порт.
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { lstat, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { loadGitConfig } from "../git/config/config.js";
import {
  resolveTopicWorktree,
  resolveWorkBranch,
} from "../git/commands/integrate-resolve.js";
import { createOrcaClient } from "../git/worktree/orca-client.js";
import { createLogger } from "../shared/log.js";
import { IntegrationHistory } from "../git/state/integration.js";
import { RefusalError } from "../git/errors.js";
import { assertIdentifier } from "../git/ids/ids.js";
import { LockTimeoutError, formatError } from "../shared/errors.js";
import { exec as defaultExec } from "../shared/exec.js";
import { withLock, writeAtomic } from "../shared/fs-atomic.js";
import { FrontmatterDocument } from "../shared/frontmatter.js";
import {
  CommitEventsError,
  commitCoordinatorEvents,
} from "./questions/commit-events.js";
import type { CommitEventsResult } from "./questions/commit-events.js";
import { activeRun } from "./run-state.js";
import { NamedLockTimeoutError } from "./scheduler/errors.js";
import { parseWorktrees, topicBranchOf } from "./scheduler/ports.js";
import {
  markFinished,
  markIntegrated,
  readRunState,
} from "./scheduler/state.js";
import type { RunEntry, RunState } from "./scheduler/types.js";
import { GIT_ENTRY } from "./start.js";
import { RunRefusedError, type RunExec } from "./types.js";

/**
 * EN: Exit code and output of a step that runs a process.
 * RU: Код завершения и вывод шага, запускающего процесс.
 */
export interface StepOutput {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}

/**
 * EN: Input of the completion step: the recorded worktree and branch of the run.
 * RU: Вход шага завершения: записанные worktree и ветка запуска.
 */
export interface CompleteInput {
  readonly root: string;
  // EN: Topic worktree: its integration history tells whether the bolt is already integrated.
  // RU: Worktree topic: его история интеграции показывает, интегрирован ли болт.
  readonly topicRoot: string;
  readonly intent: string;
  readonly bolt: string;
  readonly worktree: string;
  readonly branch: string | null;
}

/**
 * EN: Input of the integration step: the topic worktree is the working directory of `aidlc-git integrate`.
 * RU: Вход шага интеграции: worktree topic - рабочий каталог `aidlc-git integrate`.
 */
export interface IntegrateInput {
  readonly topicRoot: string;
  readonly intent: string;
  readonly bolt: string;
}

/**
 * EN: External steps of the integration; tests replace any of them.
 * RU: Внешние шаги интеграции; тесты подменяют любой из них.
 */
export interface IntegrationSteps {
  // EN: Topic worktree of the intent: the worktree of `git.topic_branch` in `git worktree list`.
  // RU: Worktree topic намерения: worktree ветки `git.topic_branch` в `git worktree list`.
  readonly topicRoot: (root: string, intent: string) => Promise<string>;
  // EN: Check that the worker completed and committed `bolt.md` on the bolt branch; the record is read as data, no
  // EN: completion script or other file of the bolt worktree runs and nothing is committed there. A missing completion
  // EN: is a `RunRefusedError`; a bolt already integrated passes.
  // RU: Проверка, что рабочий завершил и закоммитил `bolt.md` в ветке болта; запись читается как данные, ни скрипт
  // RU: завершения, ни другой файл worktree болта не запускается и ничего там не коммитится. Отсутствие завершения -
  // RU: `RunRefusedError`; уже интегрированный болт проходит.
  readonly complete: (input: CompleteInput) => Promise<StepOutput>;
  // EN: `aidlc-git integrate --bolt <bolt> --intent <intent> --json` of the running toolkit (`node <GIT_ENTRY>`) with the
  // EN: topic worktree as working directory; `AIDLC_GIT_BIN` and the launchers of the work trees are not used. `stdout`
  // EN: carries the JSON result: `result.mode: "pr"` means nothing was merged; an exit 0 without a JSON result counts as
  // EN: merged.
  // RU: `aidlc-git integrate --bolt <bolt> --intent <intent> --json` запущенного инструментария (`node <GIT_ENTRY>`) с
  // RU: worktree topic в качестве рабочего каталога; `AIDLC_GIT_BIN` и лаунчеры рабочих деревьев не используются.
  // RU: `stdout` несет JSON-результат: `result.mode: "pr"` означает, что ничего не слито; код 0 без JSON-результата
  // RU: считается слиянием.
  readonly integrate: (input: IntegrateInput) => Promise<StepOutput>;
  // EN: `commitCoordinatorEvents` of the topic worktree.
  // RU: `commitCoordinatorEvents` worktree topic.
  readonly commitEvents: (
    topicRoot: string,
    intent: string,
  ) => Promise<CommitEventsResult>;
}

// EN: Timeout of `aidlc-git integrate` in milliseconds.
// RU: Тайм-аут `aidlc-git integrate` в миллисекундах.
const STEP_TIMEOUT_MS = 600_000;

// EN: Timeout of a plain git query in milliseconds.
// RU: Тайм-аут обычного запроса git в миллисекундах.
const GIT_TIMEOUT_MS = 60_000;

const firstLine = (text: string): string =>
  text
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line !== "") ?? "";

// EN: Runs `git` with an argument array; a non-zero exit is a refusal naming the class `git failure`, the command, the
// EN: work tree and the first line of the error output.
// RU: Выполняет `git` с массивом аргументов; ненулевой код - отказ с классом `git failure`, командой, рабочим деревом и
// RU: первой строкой вывода ошибки.
async function git(
  run: RunExec,
  cwd: string,
  args: readonly string[],
): Promise<string> {
  const result = await run(["git", ...args], {
    cwd,
    timeoutMs: GIT_TIMEOUT_MS,
  });
  if (result.status !== 0) {
    const detail = firstLine(result.stderr);
    throw new RunRefusedError(
      `git failure: git ${args.slice(0, 2).join(" ")} in ${cwd} exited ${String(result.status)}${detail === "" ? "" : `: ${detail}`}`,
    );
  }
  return result.stdout;
}

// EN: Commits `path` alone when it has uncommitted changes; staged changes of other files stay staged.
// RU: Коммитит только `path`, если в нем есть незакоммиченные изменения; подготовленные изменения других файлов остаются.
async function commitPath(
  run: RunExec,
  cwd: string,
  path: string,
  message: string,
): Promise<void> {
  const status = await git(run, cwd, [
    "status",
    "--porcelain=v1",
    "--untracked-files=all",
    "--",
    path,
  ]);
  if (status.trim() === "") {
    return;
  }
  await git(run, cwd, ["add", "--", path]);
  await git(run, cwd, [
    "commit",
    "--quiet",
    "--only",
    "-m",
    message,
    "--",
    path,
  ]);
}

// EN: Only validated warning metadata is persisted; committed incoming bytes take precedence to avoid add/add conflicts.
// RU: Сохраняются только проверенные метаданные предупреждения; входящий blob имеет приоритет во избежание add/add-конфликтов.
function validateWarning(text: string, bolt: string): void {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (cause) {
    throw new RunRefusedError(`invalid cost warning of bolt ${bolt}`, {
      cause,
    });
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new RunRefusedError(`invalid cost warning metadata of bolt ${bolt}`);
  }
  const value = raw as Record<string, unknown>;
  const keys = [
    "bolt",
    "known_total_usd",
    "unknown_count",
    "threshold_usd",
    "warning",
    "delivery",
    "ts",
  ];
  if (
    Object.keys(value).length !== keys.length ||
    Object.keys(value).some((key) => !keys.includes(key)) ||
    value["bolt"] !== bolt ||
    value["warning"] !== true ||
    !["sent", "undelivered", "unknown"].includes(String(value["delivery"])) ||
    typeof value["ts"] !== "string" ||
    !Number.isFinite(Date.parse(value["ts"]))
  ) {
    throw new RunRefusedError(`invalid cost warning metadata of bolt ${bolt}`);
  }
  for (const key of ["known_total_usd", "threshold_usd", "unknown_count"]) {
    const count = value[key];
    if (
      typeof count !== "number" ||
      !Number.isFinite(count) ||
      count < 0 ||
      (key === "unknown_count" && !Number.isSafeInteger(count))
    ) {
      throw new RunRefusedError(`invalid cost warning counts of bolt ${bolt}`);
    }
  }
  if (
    (value["known_total_usd"] as number) <= (value["threshold_usd"] as number)
  ) {
    throw new RunRefusedError(
      `cost warning of bolt ${bolt} does not cross its threshold`,
    );
  }
}

// EN: The coordinator owns the run state; standalone steps use the same recorded branch resolver as integration.
// RU: Состояние запуска принадлежит координатору; отдельные шаги используют то же разрешение ветки, что интеграция.
async function warningSource(
  input: IntegrateInput,
  coordinatorRoot: string | undefined,
): Promise<{ cwd: string; ref: string } | null> {
  if (coordinatorRoot !== undefined) {
    const state = await readRunState(coordinatorRoot, input.intent);
    const source = integrableRun(state, input.bolt);
    if (source === undefined)
      throw new RunRefusedError(
        `bolt ${input.bolt} has no recorded run for cost warning persistence`,
      );
    if (source.branch !== null)
      return { cwd: input.topicRoot, ref: `refs/heads/${source.branch}` };
    if (source.worktree !== null) return { cwd: source.worktree, ref: "HEAD" };
    return null;
  }
  const environment = {
    root: input.topicRoot,
    config: await loadGitConfig(input.topicRoot),
    orca: createOrcaClient({ cwd: input.topicRoot }),
    now: () => new Date(),
    logger: createLogger(),
  };
  const target = { kind: "bolt" as const, id: input.bolt };
  const topic = await resolveTopicWorktree(environment, input.intent, target);
  const source = await resolveWorkBranch(
    environment,
    input.intent,
    target,
    topic,
  );
  return "state" in source
    ? null
    : { cwd: input.topicRoot, ref: `refs/heads/${source.branch}` };
}

// EN: Keep the real integration cleanliness guard: commit this warning alone before merging, never unrelated paths.
// RU: Сохраняет настоящую проверку чистоты интеграции: перед слиянием коммитит только предупреждение, без посторонних путей.
async function persistCostWarning(
  run: RunExec,
  input: IntegrateInput,
  incoming: boolean,
  coordinatorRoot: string | undefined,
): Promise<void> {
  assertIdentifier(input.bolt, "bolt id");
  assertIdentifier(input.intent, "intent id");
  const path = `memory-bank/bolts/${input.bolt}/cost-warning.json`;
  const file = join(input.topicRoot, path);
  const info = await lstat(file).catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  });
  if (info === null) return;
  let directory = input.topicRoot;
  for (const part of ["memory-bank", "bolts", input.bolt]) {
    directory = join(directory, part);
    const info = await lstat(directory);
    if (!info.isDirectory() || info.isSymbolicLink())
      throw new RunRefusedError(
        `invalid cost warning directory of bolt ${input.bolt}`,
      );
  }
  if (!info.isFile() || info.isSymbolicLink())
    throw new RunRefusedError(
      `invalid cost warning file of bolt ${input.bolt}`,
    );
  const lock = join(directory, "cost-warning.lock");
  const lockInfo = await lstat(lock).catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  });
  if (lockInfo?.isSymbolicLink() === true)
    throw new RunRefusedError(
      `invalid cost warning lock of bolt ${input.bolt}`,
    );
  await withLock(lock, async () => {
    const current = await lstat(file);
    if (!current.isFile() || current.isSymbolicLink())
      throw new RunRefusedError(
        `invalid cost warning file of bolt ${input.bolt}`,
      );
    validateWarning(await readFile(file, "utf8"), input.bolt);
    if (incoming) {
      const source = await warningSource(input, coordinatorRoot);
      if (source !== null) {
        const { cwd, ref } = source;
        const entry = await git(run, cwd, ["ls-tree", ref, "--", path]);
        if (entry.trim() !== "") {
          if (!/^100(?:644|755) blob [a-f0-9]+\t/.test(entry))
            throw new RunRefusedError(
              `invalid committed cost warning file of bolt ${input.bolt}`,
            );
          const committed = await git(run, cwd, [
            "cat-file",
            "blob",
            `${ref}:${path}`,
          ]);
          validateWarning(committed, input.bolt);
          await writeAtomic(file, committed);
        }
      }
    }
    await commitPath(
      run,
      input.topicRoot,
      path,
      `chore(${input.intent}): record cost warning of bolt ${input.bolt}`,
    );
  });
}

// EN: True when the integration history of `topicRoot` holds the bolt; an unreadable history counts as not integrated.
// RU: Истина, если история интеграции `topicRoot` содержит болт; нечитаемая история считается неинтегрированной.
async function isIntegrated(
  topicRoot: string,
  bolt: string,
  intent: string,
): Promise<boolean> {
  try {
    const history = await IntegrationHistory.read(topicRoot, "HEAD");
    return history.find(bolt, intent) !== null;
  } catch (error) {
    if (error instanceof RefusalError) {
      return false;
    }
    throw error;
  }
}

// EN: `status` of a bolt record text; a record without a readable header is a refusal naming the place it was read from.
// RU: `status` текста записи болта; запись без читаемого заголовка - отказ с указанием места, откуда она прочитана.
function recordStatus(text: string, place: string): unknown {
  try {
    return FrontmatterDocument.parse(text).get("status");
  } catch (error) {
    throw new RunRefusedError(
      `bolt record ${place} cannot be parsed: ${formatError(error)}`,
      { cause: error },
    );
  }
}

// EN: Text of the bolt record in the working tree of the bolt worktree, read as a file; `null` when it is missing.
// RU: Текст записи болта в рабочем дереве worktree болта, прочитанный как файл; `null`, если его нет.
async function workingRecord(file: string): Promise<string | null> {
  try {
    return await readFile(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }
    throw new RunRefusedError(
      `read bolt record ${file}: ${formatError(error)}`,
      { cause: error },
    );
  }
}

/**
 * EN: Refuses a bolt whose record is not completed and committed by the worker. The record is read as data: the blob
 * EN: of `memory-bank/bolts/<bolt>/bolt.md` at the tip of the bolt branch (`git cat-file`, no index, no hooks) and the
 * EN: file of the working tree; no file of the bolt worktree is executed and nothing is written there. A committed
 * EN: `status: complete` passes; a record completed only in the working tree, or not complete at all, is a
 * EN: `RunRefusedError` naming the bolt and the missing completion; a bolt worktree that does not exist is a
 * EN: `RunRefusedError` naming the class `missing worktree` and its path.
 * RU: Отклоняет болт, чья запись не завершена и не закоммичена рабочим. Запись читается как данные: blob
 * RU: `memory-bank/bolts/<bolt>/bolt.md` на вершине ветки болта (`git cat-file`, без индекса и хуков) и файл рабочего
 * RU: дерева; ни один файл worktree болта не исполняется и ничего туда не пишется. Закоммиченный `status: complete`
 * RU: проходит; запись, завершенная только в рабочем дереве или не завершенная вовсе, - `RunRefusedError` с именем болта
 * RU: и отсутствующим завершением; несуществующий worktree болта - `RunRefusedError` с классом `missing worktree` и его
 * RU: путем.
 */
async function requireCommittedCompletion(
  run: RunExec,
  input: CompleteInput,
): Promise<void> {
  const record = `memory-bank/bolts/${input.bolt}/bolt.md`;
  const ref = input.branch === null ? "HEAD" : `refs/heads/${input.branch}`;
  const order =
    "the worker completes its bolt record with bolt-complete.cjs and commits it before the coordinator runs aidlc-run finish; the run is still active";
  if (!existsSync(input.worktree)) {
    throw new RunRefusedError(
      `missing worktree: the bolt worktree ${input.worktree} of bolt ${input.bolt} does not exist, so its committed bolt record cannot be read; the run is still active: restore the worktree or end the run with aidlc-run finish ${input.bolt} --outcome failed`,
    );
  }
  const shown = await run(["git", "cat-file", "blob", `${ref}:${record}`], {
    cwd: input.worktree,
    timeoutMs: GIT_TIMEOUT_MS,
  });
  const committed =
    shown.status === 0
      ? recordStatus(shown.stdout, `${record} on ${ref} in ${input.worktree}`)
      : undefined;
  if (committed === "complete") {
    return;
  }
  const working = await workingRecord(join(input.worktree, record));
  const workingStatus =
    working === null
      ? undefined
      : recordStatus(working, `${record} in ${input.worktree}`);
  if (workingStatus === "complete") {
    throw new RunRefusedError(
      `bolt ${input.bolt}: the completion of its bolt record is not committed: ${record} is complete in the working tree of ${input.worktree} but not on ${ref}; ${order}`,
    );
  }
  const found =
    shown.status === 0
      ? `status ${JSON.stringify(committed ?? null)} on ${ref}`
      : `no committed ${record} on ${ref}`;
  throw new RunRefusedError(
    `bolt ${input.bolt}: its bolt record is not marked complete (${found} in ${input.worktree}); ${order}`,
  );
}

/**
 * EN: The real steps; processes go through `exec` (argument arrays, no shell).
 * RU: Настоящие шаги; процессы запускаются через `exec` (массивы аргументов, без shell).
 */
export function defaultIntegrationSteps(
  exec: RunExec = defaultExec,
  coordinatorRoot?: string,
): IntegrationSteps {
  return {
    async topicRoot(root, intent) {
      const topic = await topicBranchOf(root, intent);
      if (topic === undefined) {
        throw new RunRefusedError(
          `intent ${intent} names no topic branch in the git block of its requirements.md, so there is no topic worktree to integrate in`,
        );
      }
      const listed = parseWorktrees(
        await git(exec, root, ["worktree", "list", "--porcelain"]),
      ).find((entry) => entry.branch === topic);
      if (listed === undefined) {
        throw new RunRefusedError(
          `topic branch ${topic} of intent ${intent} is not checked out in any worktree of ${root}`,
        );
      }
      return listed.path;
    },
    async complete(input) {
      // EN: A bolt already integrated in the topic history needs no completion and its worktree may be gone.
      // RU: Болт, уже интегрированный в истории topic, не требует завершения, его worktree мог быть удален.
      if (await isIntegrated(input.topicRoot, input.bolt, input.intent)) {
        return { exitCode: 0, stdout: "", stderr: "" };
      }
      await requireCommittedCompletion(exec, input);
      return { exitCode: 0, stdout: "", stderr: "" };
    },
    async integrate(input) {
      const history = await IntegrationHistory.read(input.topicRoot, "HEAD");
      if (history.find(input.bolt, input.intent) !== null) {
        await persistCostWarning(exec, input, false, coordinatorRoot);
        return {
          exitCode: 0,
          stdout: `bolt ${input.bolt} is already integrated in ${input.topicRoot}\n`,
          stderr: "",
        };
      }
      // EN: `aidlc-git integrate` refuses a topic worktree with uncommitted files: the run record of the bolt and the
      // EN: coordinator events written by the run are committed first.
      // RU: `aidlc-git integrate` отклоняет worktree topic с незакоммиченными файлами: запись запуска болта и события
      // RU: координатора, записанные запуском, коммитятся первыми.
      await commitPath(
        exec,
        input.topicRoot,
        `memory-bank/bolts/${input.bolt}/model-runs.jsonl`,
        `chore(${input.intent}): record model runs of bolt ${input.bolt}`,
      );
      await persistCostWarning(exec, input, true, coordinatorRoot);
      await commitCoordinatorEvents(input.topicRoot, input.intent);
      const merged = await exec(
        [
          process.execPath,
          GIT_ENTRY,
          "integrate",
          "--bolt",
          input.bolt,
          "--intent",
          input.intent,
          "--json",
        ],
        { cwd: input.topicRoot, timeoutMs: STEP_TIMEOUT_MS },
      );
      return {
        exitCode: merged.status ?? 1,
        stdout: merged.stdout,
        stderr: merged.stderr,
      };
    },
    commitEvents: (topicRoot, intent) =>
      commitCoordinatorEvents(topicRoot, intent),
  };
}

/**
 * EN: The finished run to integrate.
 * RU: Завершенный запуск для интеграции.
 */
export interface IntegrateRunInput {
  readonly root: string;
  readonly intent: string;
  readonly bolt: string;
  readonly outcome: "completed" | "failed";
  readonly now?: () => Date;
}

/**
 * EN: MR/PR text printed by `aidlc-git integrate` with `bolt_integration: pr`.
 * RU: Текст MR/PR, который печатает `aidlc-git integrate` при `bolt_integration: pr`.
 */
export interface MergeRequestText {
  readonly title: string;
  readonly body: string;
}

/**
 * EN: Result of the integration: the outcome, the run entry after the change, the step outputs and the exit code of the
 * EN: command. `status`: `integrated` (merged, events committed), `failed` (failed outcome), `active` (nothing merged:
 * EN: mode `pr` or a non-zero exit of `aidlc-git integrate`; the run keeps `ended: null`) or `finished` (a retried run
 * EN: that was already ended and is still not merged). `reason` says why a run was not merged: the MR/PR to open, the
 * EN: `--continue` procedure of a conflict or the error line of `aidlc-git integrate`.
 * RU: Результат интеграции: итог, запись запуска после изменения, выводы шагов и код завершения команды. `status`:
 * RU: `integrated` (слит, события закоммичены), `failed` (итог failed), `active` (ничего не слито: режим `pr` или
 * RU: ненулевой код `aidlc-git integrate`; запуск сохраняет `ended: null`) или `finished` (повторяемый запуск, уже
 * RU: завершенный и все еще не слитый). `reason` объясняет, почему запуск не слит: MR/PR, который нужно открыть,
 * RU: процедура `--continue` конфликта или строка ошибки `aidlc-git integrate`.
 */
export interface IntegrateRunResult {
  readonly status: "integrated" | "finished" | "failed" | "active";
  readonly run: RunEntry;
  readonly topicRoot: string | null;
  readonly integrate: StepOutput | null;
  readonly events: CommitEventsResult | null;
  readonly exitCode: number;
  readonly procedure: string | null;
  // EN: `result.mode` of `aidlc-git integrate --json` (`local-merge`, `pr`, `session`), `null` without a JSON result.
  // RU: `result.mode` из `aidlc-git integrate --json` (`local-merge`, `pr`, `session`), `null` без JSON-результата.
  readonly mode: string | null;
  readonly reason: string | null;
  readonly mergeRequest: MergeRequestText | null;
}

/**
 * EN: Options of `integrateRun`: replaced steps and the process runner of the real steps.
 * RU: Параметры `integrateRun`: подмененные шаги и запуск процессов для настоящих шагов.
 */
export interface IntegrateRunOptions {
  readonly steps?: Partial<IntegrationSteps>;
  readonly exec?: RunExec;
}

/**
 * EN: The run of a bolt a completed finish integrates: the active run, else the latest run when it is `finished` (merged
 * EN: or left by an earlier version, not yet integrated), so a finish whose events commit was refused can be retried.
 * RU: Запуск болта, который интегрирует finish с итогом completed: активный запуск, иначе последний запуск, если он
 * RU: `finished` (слит или оставлен прежней версией, еще не интегрирован), поэтому finish с отклоненным коммитом событий
 * RU: можно повторить.
 */
export function integrableRun(
  state: RunState,
  bolt: string,
): RunEntry | undefined {
  const active = activeRun(state, bolt);
  if (active !== undefined) {
    return active;
  }
  const latest = [...state.runs].reverse().find((run) => run.bolt === bolt);
  return latest?.status === "finished" ? latest : undefined;
}

// EN: Timeout of the wait for the finish lock of a topic worktree: one integration of another finish may hold it for
// EN: the whole `aidlc-git integrate` timeout.
// RU: Тайм-аут ожидания блокировки finish worktree topic: одна интеграция другого finish может удерживать ее весь
// RU: тайм-аут `aidlc-git integrate`.
const FINISH_LOCK_TIMEOUT_MS = 2 * STEP_TIMEOUT_MS;

// EN: Git common directory of a work tree as an absolute path, `null` when it cannot be resolved (not a git work tree,
// EN: missing directory). The lock location is not an integration step, so the real git runs here.
// RU: Общий каталог git рабочего дерева в виде абсолютного пути, `null`, если его нельзя определить (не рабочее дерево
// RU: git, отсутствующий каталог). Место блокировки - не шаг интеграции, поэтому здесь выполняется настоящий git.
async function gitCommonDir(workTree: string): Promise<string | null> {
  const result = await defaultExec(["git", "rev-parse", "--git-common-dir"], {
    cwd: workTree,
    timeoutMs: GIT_TIMEOUT_MS,
  }).catch(() => null);
  const path = result?.stdout.trim() ?? "";
  return result?.status === 0 && path !== "" ? resolve(workTree, path) : null;
}

/**
 * EN: Lock directory of the finishes of a topic worktree: `<git-common-dir>/aidlc/finish-<topic-hash>.lock`, where the
 * EN: hash is taken over the resolved topic worktree path. A topic worktree whose git common dir cannot be resolved uses
 * EN: `<tmpdir>/aidlc-finish-<topic-hash>.lock`, so finishes stay serialized and the lock never fails for that reason.
 * RU: Каталог блокировки завершений worktree topic: `<git-common-dir>/aidlc/finish-<topic-hash>.lock`, где хеш берется
 * RU: от нормализованного пути worktree topic. Worktree topic, общий каталог git которого нельзя определить, использует
 * RU: `<tmpdir>/aidlc-finish-<topic-hash>.lock`, поэтому завершения остаются последовательными, а блокировка по этой
 * RU: причине не дает сбоя.
 */
export async function finishLockDir(topicRoot: string): Promise<string> {
  const hash = createHash("sha256")
    .update(resolve(topicRoot))
    .digest("hex")
    .slice(0, 16);
  const common = await gitCommonDir(topicRoot);
  return common === null
    ? join(tmpdir(), `aidlc-finish-${hash}.lock`)
    : join(common, "aidlc", `finish-${hash}.lock`);
}

// EN: Mode and MR/PR text of the JSON result of `aidlc-git integrate --json` (its last JSON line); `null` fields when
// EN: the output carries no JSON result.
// RU: Режим и текст MR/PR из JSON-результата `aidlc-git integrate --json` (его последней строки JSON); поля `null`, если
// RU: вывод не содержит JSON-результата.
function integrateResult(stdout: string): {
  mode: string | null;
  mergeRequest: MergeRequestText | null;
} {
  const line = stdout
    .trim()
    .split("\n")
    .map((text) => text.trim())
    .filter((text) => text.startsWith("{"))
    .at(-1);
  let document: unknown = null;
  if (line !== undefined) {
    try {
      document = JSON.parse(line);
    } catch {
      document = null;
    }
  }
  const result =
    typeof document === "object" && document !== null
      ? (document as { result?: unknown }).result
      : undefined;
  if (typeof result !== "object" || result === null) {
    return { mode: null, mergeRequest: null };
  }
  const { mode, title, body } = result as Record<string, unknown>;
  return {
    mode: typeof mode === "string" ? mode : null,
    mergeRequest:
      typeof title === "string" && typeof body === "string"
        ? { title, body }
        : null,
  };
}

/**
 * EN: Completed outcome, under the finish lock of the topic worktree (`finishLockDir`, `withLock`), so two finishes in
 * EN: one topic worktree integrate one after the other: check of the completion committed by the worker (a missing one
 * EN: refuses and leaves the run active), `aidlc-git integrate --json` from the topic worktree, then by its outcome:
 * EN: merged (exit 0, mode other than `pr`) - `markFinished`, the commit of the coordinator events and only then the
 * EN: status `integrated`; a refused events commit rejects with a `CommitEventsError` naming its cause and leaves the
 * EN: run `finished`, which a later finish retries. Not merged (mode `pr` or a non-zero exit) - the run is left as it is
 * EN: (`ended: null`) and the result carries the reason and the exit code. A session bolt skips the integration.
 * EN: Failed outcome: `markFinished(failed)` only.
 * RU: Итог completed под блокировкой finish worktree topic (`finishLockDir`, `withLock`), поэтому два завершения в одном
 * RU: worktree topic интегрируются одно за другим: проверка завершения, закоммиченного рабочим (его отсутствие - отказ,
 * RU: запуск остается активным), `aidlc-git integrate --json` из worktree topic, затем по его итогу: слит (код 0, режим
 * RU: не `pr`) - `markFinished`, коммит событий координатора и только затем статус `integrated`; отклоненный коммит
 * RU: событий отклоняется с `CommitEventsError` с его причиной и оставляет запуск `finished`, который повторяет
 * RU: следующий finish. Не слит (режим `pr` или ненулевой код) - запуск остается как есть (`ended: null`), а результат
 * RU: содержит причину и код завершения. Болт сессии пропускает интеграцию. Итог failed: только `markFinished(failed)`.
 */
export async function integrateRun(
  input: IntegrateRunInput,
  options: IntegrateRunOptions = {},
): Promise<IntegrateRunResult> {
  const { root, intent, bolt } = input;
  const steps: IntegrationSteps = {
    ...defaultIntegrationSteps(options.exec, root),
    ...options.steps,
  };
  const clock = input.now === undefined ? {} : { now: input.now };
  if (input.outcome === "failed") {
    const failed = await markFinished(root, intent, bolt, "failed", clock);
    return {
      status: "failed",
      run: failed.run,
      topicRoot: null,
      integrate: null,
      events: null,
      exitCode: 0,
      procedure: null,
      mode: null,
      reason: null,
      mergeRequest: null,
    };
  }
  if (integrableRun(await readRunState(root, intent), bolt) === undefined) {
    throw new RefusalError(
      `bolt ${bolt} has no active run to integrate in intent ${intent}`,
    );
  }
  const topicRoot = await steps.topicRoot(root, intent);
  const lockDir = await finishLockDir(topicRoot);
  return withLock(
    lockDir,
    () => integrateLocked(input, steps, topicRoot, clock),
    { timeoutMs: FINISH_LOCK_TIMEOUT_MS },
  ).catch((error: unknown) => {
    throw error instanceof LockTimeoutError
      ? new NamedLockTimeoutError(
          `the finish lock of topic worktree ${topicRoot}`,
          lockDir,
          error,
        )
      : error;
  });
}

// EN: The integration of a completed run while the finish lock of the topic worktree is held; the run is read again
// EN: under the lock, so a finish that waited sees what the previous one wrote.
// RU: Интеграция завершенного запуска, пока удерживается блокировка finish worktree topic; запуск читается заново под
// RU: блокировкой, поэтому ожидавший finish видит то, что записал предыдущий.
async function integrateLocked(
  input: IntegrateRunInput,
  steps: IntegrationSteps,
  topicRoot: string,
  clock: { readonly now?: () => Date },
): Promise<IntegrateRunResult> {
  const { root, intent, bolt } = input;
  const run = integrableRun(await readRunState(root, intent), bolt);
  if (run === undefined) {
    throw new RefusalError(
      `bolt ${bolt} has no active run to integrate in intent ${intent}`,
    );
  }
  if (run.worktree !== null) {
    const completed = await steps.complete({
      root,
      topicRoot,
      intent,
      bolt,
      worktree: run.worktree,
      branch: run.branch,
    });
    if (completed.exitCode !== 0) {
      const detail = firstLine(completed.stderr);
      throw new RunRefusedError(
        `completion of bolt ${bolt} in ${run.worktree} exited ${String(completed.exitCode)}${detail === "" ? "" : `: ${detail}`}; the run is still active`,
      );
    }
  }
  // EN: A session bolt works on the topic branch itself: there is no bolt branch to merge.
  // RU: Болт сессии работает в самой ветке topic: сливать ветку болта не требуется.
  // EN: A run on its own bolt branch is merged whatever the backend; only a run without a branch, on the topic branch or
  // EN: in the topic worktree itself has nothing to merge.
  // RU: Запуск в собственной ветке болта сливается при любом бэкенде; сливать нечего только у запуска без ветки, в ветке
  // RU: topic или в самом worktree topic.
  const topicBranch = await topicBranchOf(root, intent);
  const session =
    run.branch === null ||
    run.branch === topicBranch ||
    run.worktree === null ||
    run.worktree === topicRoot;
  const integrate = session
    ? null
    : await steps.integrate({ topicRoot, intent, bolt });
  const { mode, mergeRequest } =
    integrate === null
      ? { mode: null, mergeRequest: null }
      : integrateResult(integrate.stdout);
  if (integrate !== null && (integrate.exitCode !== 0 || mode === "pr")) {
    const procedure = integrate.stderr.includes("--continue")
      ? integrate.stderr.trim()
      : null;
    return {
      status: run.ended === null ? "active" : "finished",
      run,
      topicRoot,
      integrate,
      events: null,
      exitCode: integrate.exitCode,
      procedure,
      mode,
      reason: notMergedReason(bolt, integrate, mergeRequest, procedure),
      mergeRequest,
    };
  }
  if (run.ended === null) {
    await markFinished(root, intent, bolt, "finished", clock);
  }
  const failEvents = (error: unknown): never => {
    throw new CommitEventsError(
      `bolt ${bolt} is merged but the events commit of memory-bank/intents/${intent}/events.jsonl in ${topicRoot} failed: ${formatError(error)}; the run is finished and not integrated: remove the cause and run aidlc-run finish ${bolt} --outcome completed again`,
      { cause: error },
    );
  };
  const events = await steps.commitEvents(topicRoot, intent).catch(failEvents);
  const integrated = await markIntegrated(root, intent, bolt, clock);
  return {
    status: "integrated",
    run: integrated.run,
    topicRoot,
    integrate,
    events,
    exitCode: 0,
    procedure: null,
    mode,
    reason: null,
    mergeRequest: null,
  };
}

// EN: Reason of an integration that merged nothing: the MR/PR to open for mode `pr`, the `--continue` procedure of a
// EN: conflict, else the first error line of `aidlc-git integrate` with its exit code.
// RU: Причина интеграции, которая ничего не слила: MR/PR, который нужно открыть, для режима `pr`, процедура `--continue`
// RU: конфликта, иначе первая строка ошибки `aidlc-git integrate` с его кодом.
function notMergedReason(
  bolt: string,
  integrate: StepOutput,
  mergeRequest: MergeRequestText | null,
  procedure: string | null,
): string {
  if (integrate.exitCode === 0) {
    return `bolt_integration is pr: aidlc-git integrate merged nothing; open the MR/PR${mergeRequest === null ? "" : ` "${mergeRequest.title}"`} for bolt ${bolt}, the run stays active until the merge reaches the topic branch and aidlc-run finish runs again`;
  }
  if (procedure !== null) {
    return procedure;
  }
  const line = firstLine(integrate.stderr).replace(/^error:\s*/, "");
  return `aidlc-git integrate exited ${String(integrate.exitCode)}${line === "" ? "" : `: ${line}`}; nothing merged, the run stays active`;
}
