// EN: Integration of a finished run by `aidlc-run finish`: the bolt record is completed in the bolt worktree, the bolt
// EN: branch is merged with `aidlc-git integrate` from the topic worktree, the run is marked finished and integrated in
// EN: `run-state.json` and the coordinator events are committed on the topic branch. Every external step is a port.
// RU: Интеграция завершенного запуска командой `aidlc-run finish`: запись болта завершается в worktree болта, ветка болта
// RU: сливается через `aidlc-git integrate` из worktree topic, запуск помечается завершенным и интегрированным в
// RU: `run-state.json`, события координатора коммитятся в ветку topic. Каждый внешний шаг - порт.
import { join } from "node:path";
import { IntegrationHistory } from "../git/state/integration.js";
import { RefusalError } from "../git/errors.js";
import { exec as defaultExec } from "../shared/exec.js";
import { readFrontmatter } from "../shared/frontmatter.js";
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
  // EN: Topic worktree: the toolkit script is taken from it, never from the bolt worktree.
  // RU: Worktree topic: скрипт инструментария берется из него, а не из worktree болта.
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
  // EN: `node .specsmd/aidlc/scripts/bolt-complete.cjs <bolt>` in the bolt worktree when `bolt.md` is not complete,
  // EN: then a commit of the changes on the bolt branch.
  // RU: `node .specsmd/aidlc/scripts/bolt-complete.cjs <bolt>` в worktree болта, если `bolt.md` не завершен, затем
  // RU: коммит изменений в ветке болта.
  readonly complete: (input: CompleteInput) => Promise<StepOutput>;
  // EN: `aidlc-git integrate --bolt <bolt> --intent <intent>` with the topic worktree as working directory.
  // RU: `aidlc-git integrate --bolt <bolt> --intent <intent>` с worktree topic в качестве рабочего каталога.
  readonly integrate: (input: IntegrateInput) => Promise<StepOutput>;
  // EN: `commitCoordinatorEvents` of the topic worktree.
  // RU: `commitCoordinatorEvents` worktree topic.
  readonly commitEvents: (
    topicRoot: string,
    intent: string,
  ) => Promise<CommitEventsResult>;
}

// EN: Timeout of `aidlc-git integrate` and `bolt-complete.cjs` in milliseconds.
// RU: Тайм-аут `aidlc-git integrate` и `bolt-complete.cjs` в миллисекундах.
const STEP_TIMEOUT_MS = 600_000;

// EN: Timeout of a plain git query in milliseconds.
// RU: Тайм-аут обычного запроса git в миллисекундах.
const GIT_TIMEOUT_MS = 60_000;

const COMPLETE_SCRIPT = join(
  ".specsmd",
  "aidlc",
  "scripts",
  "bolt-complete.cjs",
);

// EN: Launcher of `aidlc-git` in a work tree root.
// RU: Лаунчер `aidlc-git` в корне рабочего дерева.
const GIT_LAUNCHER = join("integrations", "specsmd", "bin", "aidlc-git");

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

async function boltStatus(worktree: string, bolt: string): Promise<unknown> {
  const file = join(worktree, "memory-bank", "bolts", bolt, "bolt.md");
  return (await readFrontmatter(file)).get("status");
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
      if ((await boltStatus(input.worktree, input.bolt)) === "complete") {
        return { exitCode: 0, stdout: "", stderr: "" };
      }
      const done = await exec(
        [process.execPath, join(input.topicRoot, COMPLETE_SCRIPT), input.bolt],
        {
          cwd: input.worktree,
          // EN: The launcher of the topic root runs the script's git steps, never the one built in the bolt worktree.
          // RU: Git-шаги скрипта выполняет лаунчер корня topic, а не лаунчер, собранный в worktree болта.
          env: {
            ...process.env,
            AIDLC_GIT_BIN: join(input.topicRoot, GIT_LAUNCHER),
          },
          timeoutMs: STEP_TIMEOUT_MS,
        },
      );
      const exitCode = done.status ?? 1;
      if (exitCode === 0) {
        await git(exec, input.worktree, ["add", "-A", "--", "memory-bank"]);
        const staged = await exec(
          ["git", "diff", "--cached", "--quiet", "--", "memory-bank"],
          { cwd: input.worktree, timeoutMs: GIT_TIMEOUT_MS },
        );
        if (staged.status === 1) {
          await git(exec, input.worktree, [
            "commit",
            "--quiet",
            "-m",
            `chore(${input.intent}): complete bolt ${input.bolt}`,
          ]);
        }
      }
      return { exitCode, stdout: done.stdout, stderr: done.stderr };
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
 * EN: Completed outcome: complete, integrate from the topic worktree, `markFinished` and the status `integrated`, commit
 * EN: of the coordinator events; a conflict leaves the run `finished` and commits nothing more; a session bolt skips the
 * EN: integration. Failed outcome: `markFinished(failed)` only.
 * RU: Итог completed: завершение, интеграция из worktree topic, `markFinished` и статус `integrated`, коммит событий
 * RU: координатора; конфликт оставляет запуск `finished` и больше ничего не коммитит; болт сессии пропускает интеграцию.
 * RU: Итог failed: только `markFinished(failed)`.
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
