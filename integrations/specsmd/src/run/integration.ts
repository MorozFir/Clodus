// EN: Integration of a finished run by `aidlc-run finish`: the bolt record completed and committed by the worker in the
// EN: bolt worktree is checked as data (no file of the bolt worktree runs), the bolt branch is merged with
// EN: `aidlc-git integrate` of the running toolkit from the topic worktree, the run is marked finished and integrated in
// EN: `run-state.json` and the coordinator events are committed on the topic branch. Every external step is a port.
// RU: Интеграция завершенного запуска командой `aidlc-run finish`: запись болта, завершенная и закоммиченная рабочим в
// RU: worktree болта, проверяется как данные (ни один файл worktree болта не запускается), ветка болта сливается через
// RU: `aidlc-git integrate` запущенного инструментария из worktree topic, запуск помечается завершенным и
// RU: интегрированным в `run-state.json`, события координатора коммитятся в ветку topic. Каждый внешний шаг - порт.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { IntegrationHistory } from "../git/state/integration.js";
import { RefusalError } from "../git/errors.js";
import { formatError } from "../shared/errors.js";
import { exec as defaultExec } from "../shared/exec.js";
import { FrontmatterDocument } from "../shared/frontmatter.js";
import { commitCoordinatorEvents } from "./questions/commit-events.js";
import type { CommitEventsResult } from "./questions/commit-events.js";
import { activeRun } from "./run-state.js";
import { parseWorktrees, topicBranchOf } from "./scheduler/ports.js";
import {
  markFinished,
  markIntegrated,
  readRunState,
} from "./scheduler/state.js";
import type { RunEntry } from "./scheduler/types.js";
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
  // EN: `aidlc-git integrate --bolt <bolt> --intent <intent>` of the running toolkit (`node <GIT_ENTRY>`) with the topic
  // EN: worktree as working directory; `AIDLC_GIT_BIN` and the launchers of the work trees are not used.
  // RU: `aidlc-git integrate --bolt <bolt> --intent <intent>` запущенного инструментария (`node <GIT_ENTRY>`) с worktree
  // RU: topic в качестве рабочего каталога; `AIDLC_GIT_BIN` и лаунчеры рабочих деревьев не используются.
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

// EN: Runs `git` with an argument array; a non-zero exit is a refusal naming the first line of the error output.
// RU: Выполняет `git` с массивом аргументов; ненулевой код - отказ с первой строкой вывода ошибки.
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
      `git ${args.slice(0, 2).join(" ")} in ${cwd} exited ${String(result.status)}${detail === "" ? "" : `: ${detail}`}`,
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
 * EN: `RunRefusedError` naming the bolt and the missing completion.
 * RU: Отклоняет болт, чья запись не завершена и не закоммичена рабочим. Запись читается как данные: blob
 * RU: `memory-bank/bolts/<bolt>/bolt.md` на вершине ветки болта (`git cat-file`, без индекса и хуков) и файл рабочего
 * RU: дерева; ни один файл worktree болта не исполняется и ничего туда не пишется. Закоммиченный `status: complete`
 * RU: проходит; запись, завершенная только в рабочем дереве или не завершенная вовсе, - `RunRefusedError` с именем болта
 * RU: и отсутствующим завершением.
 */
async function requireCommittedCompletion(
  run: RunExec,
  input: CompleteInput,
): Promise<void> {
  const record = `memory-bank/bolts/${input.bolt}/bolt.md`;
  const ref = input.branch === null ? "HEAD" : `refs/heads/${input.branch}`;
  const order =
    "the worker completes its bolt record with bolt-complete.cjs and commits it before the coordinator runs aidlc-run finish; the run is still active";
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
 * EN: Result of the integration: the status written, the run entry after the change, the step outputs and the exit
 * EN: code of the command (the `aidlc-git integrate` code on a conflict, with the `--continue` procedure).
 * RU: Результат интеграции: записанный статус, запись запуска после изменения, выводы шагов и код завершения команды
 * RU: (код `aidlc-git integrate` при конфликте, с процедурой `--continue`).
 */
export interface IntegrateRunResult {
  readonly status: "integrated" | "finished" | "failed";
  readonly run: RunEntry;
  readonly topicRoot: string | null;
  readonly integrate: StepOutput | null;
  readonly events: CommitEventsResult | null;
  readonly exitCode: number;
  readonly procedure: string | null;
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
 * EN: Completed outcome: check of the completion committed by the worker (a missing one refuses and leaves the run
 * EN: active), integrate from the topic worktree, `markFinished` and the status `integrated`, commit of the coordinator
 * EN: events; a conflict leaves the run `finished` and commits nothing more; a session bolt skips the integration.
 * EN: Failed outcome: `markFinished(failed)` only.
 * RU: Итог completed: проверка завершения, закоммиченного рабочим (его отсутствие - отказ, запуск остается активным),
 * RU: интеграция из worktree topic, `markFinished` и статус `integrated`, коммит событий координатора; конфликт
 * RU: оставляет запуск `finished` и больше ничего не коммитит; болт сессии пропускает интеграцию. Итог failed: только
 * RU: `markFinished(failed)`.
 */
export async function integrateRun(
  input: IntegrateRunInput,
  options: IntegrateRunOptions = {},
): Promise<IntegrateRunResult> {
  const { root, intent, bolt } = input;
  const steps: IntegrationSteps = {
    ...defaultIntegrationSteps(options.exec),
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
    };
  }
  const run = activeRun(await readRunState(root, intent), bolt);
  if (run === undefined) {
    throw new RefusalError(
      `bolt ${bolt} has no active run to integrate in intent ${intent}`,
    );
  }
  const topicRoot = await steps.topicRoot(root, intent);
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
  const finished = await markFinished(root, intent, bolt, "finished", clock);
  if (integrate !== null && integrate.exitCode !== 0) {
    return {
      status: "finished",
      run: finished.run,
      topicRoot,
      integrate,
      events: null,
      exitCode: integrate.exitCode,
      procedure: integrate.stderr.includes("--continue")
        ? integrate.stderr.trim()
        : null,
    };
  }
  const integrated = await markIntegrated(root, intent, bolt, clock);
  const events = await steps.commitEvents(topicRoot, intent);
  return {
    status: "integrated",
    run: integrated.run,
    topicRoot,
    integrate,
    events,
    exitCode: 0,
    procedure: null,
  };
}
