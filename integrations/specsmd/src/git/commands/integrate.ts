import { realpathSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type {
  CommandContext,
  CommandOutcome,
  CommandSpec,
} from "../../shared/cli.js";
import {
  AidlcError,
  UsageError,
  exitCodeOf,
  formatError,
} from "../../shared/errors.js";
import { FrontmatterDocument } from "../../shared/frontmatter.js";
import { uncoveredCheckConfigs } from "../../hook/path-rules-config.js";
import { GIT_EXIT } from "../../shared/exit-codes.js";
import { isWorkerRole, workerRoleText } from "../../gate/loop/worker-role.js";
import { RefusalError } from "../errors.js";
import { assertGeneratedMergeRequest } from "../finish/pull-request-file.js";
import { assertIdentifier } from "../ids/ids.js";
import { oneLine, type Change } from "../messages/changes.js";
import { branchChanges, stagedChanges } from "../messages/diff.js";
import {
  renderIntegrationMessage,
  renderPullRequest,
  type IntegrationTarget,
} from "../messages/templates.js";
import { activeVerifyLoops, describeLoops } from "../state/verify-loop.js";
import {
  passingSuiteResult,
  recordSkippedSuite,
  runAndRecordSuite,
  suiteFailureText,
  suiteLine,
  suiteSummary,
  type SuiteOutcome,
} from "../suite/gate.js";
import type { SuiteCommand } from "../suite/suite.js";
import { assertDispatchUnchanged } from "../suite/dispatch-boundary.js";
import { suiteCommandsAt } from "../suite/topic-suite.js";
import { defaultGitRun } from "../worktree/git-run.js";
import { providerFor } from "../worktree/select.js";
import type { GitRun } from "../worktree/types.js";
import { refusing } from "./common.js";
import {
  gitOutput,
  readBoltRecord,
  statusEntries,
  withPrivateFiles,
} from "./commit-files.js";
import {
  containedInTopic,
  integrationMerge,
  resolveTopicWorktree,
  resolveWorkBranch,
  type ResolvedTopic,
  type ResolvedWork,
} from "./integrate-resolve.js";
import {
  openEnvironment,
  stageBranchesRemoved,
  type GitCliDeps,
  type StartEnvironment,
} from "./start-context.js";

// EN: Command `integrate`: merges the branch of a complete bolt into the topic branch with one `--no-ff` merge commit
// EN: that carries the trailers `Bolt:`/`Intent:`, runs the project suite of the topic commit before the merge on the
// EN: merge (a failure or an error of the suite step returns the topic branch to the pre-merge commit), then removes the
// EN: bolt worktree and branch. No record commit is written: the integration is the merge itself. `--continue` commits
// EN: a merge resolved by hand on the topic branch.
// EN: `--skip-suite --reason <text>` merges without the suite and records the reason; it is refused under the worker role.
// RU: Команда `integrate`: сливает ветку завершенного болта в ветку topic одним merge-коммитом `--no-ff` с трейлерами
// RU: `Bolt:`/`Intent:`, выполняет на слиянии набор проверок коммита topic до слияния (неудача или ошибка шага набора
// RU: возвращает ветку topic к коммиту до слияния), затем удаляет worktree и ветку болта. Коммит записи не создается:
// RU: интеграция - это само слияние.
// RU: `--continue` коммитит слияние, разрешенное вручную в ветке topic. `--skip-suite --reason <text>` сливает без
// RU: набора и записывает причину; под ролью рабочего отклоняется.

interface Options {
  readonly intent: string;
  readonly target: IntegrationTarget;
  readonly summary: string | undefined;
  readonly breaking: string[];
  readonly verification: string[];
  readonly resume: boolean;
  /** EN: Reason of `--skip-suite`; `undefined` runs the suite. RU: Причина `--skip-suite`; `undefined` запускает набор. */
  readonly skipSuite: string | undefined;
}

/**
 * EN: The suite step of a merge: the environment of the suite commands and the reason of a skip.
 * RU: Шаг набора проверок для слияния: окружение команд набора и причина пропуска.
 */
interface SuiteStep {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly skipReason: string | undefined;
}

/**
 * EN: The suite step of one merge with its commands, read from `memory-bank/git.yaml` of the topic commit before the
 * EN: merge.
 * RU: Шаг набора проверок одного слияния с его командами, прочитанными из `memory-bank/git.yaml` коммита topic до
 * RU: слияния.
 */
interface MergeSuite extends SuiteStep {
  readonly preMerge: string;
  readonly commands: readonly SuiteCommand[];
}

// EN: The suite step of a merge onto `preMerge`: the commands are those of `memory-bank/git.yaml` in the topic commit
// EN: `preMerge`, never those of the merged tree, of a staged resolution or of the work tree the command runs in.
// RU: Шаг набора проверок для слияния поверх `preMerge`: команды берутся из `memory-bank/git.yaml` коммита topic
// RU: `preMerge`, но никогда не из слитого дерева, проиндексированного разрешения или рабочего дерева, где запущена команда.
async function mergeSuite(
  topic: ResolvedTopic,
  preMerge: string,
  step: SuiteStep,
): Promise<MergeSuite> {
  return {
    ...step,
    preMerge,
    commands: await suiteCommandsAt(defaultGitRun, topic.worktree, preMerge),
  };
}

function samePath(left: string, right: string): boolean {
  const real = (path: string): string => {
    try {
      return realpathSync(path);
    } catch {
      return resolve(path);
    }
  };
  return real(left) === real(right);
}

// EN: Refuses (exit 3) a work tree that has staged, modified or untracked files.
// RU: Отказывает (код 3), если в рабочем дереве есть проиндексированные, измененные или неотслеживаемые файлы.
async function assertClean(
  run: GitRun,
  directory: string,
  label: string,
): Promise<void> {
  const entries = await statusEntries(run, directory);
  if (entries.length > 0) {
    const shown = entries
      .slice(0, 5)
      .map((entry) => oneLine(entry.path))
      .join(", ");
    throw new RefusalError(
      `${label} ${directory} has uncommitted changes (${shown}${entries.length > 5 ? ", ..." : ""}); nothing merged`,
    );
  }
}

async function headOf(run: GitRun, directory: string): Promise<string> {
  const result = await run(["rev-parse", "HEAD"], { cwd: directory });
  const head = result.stdout.trim();
  if (result.status !== 0 || head === "") {
    throw new AidlcError(
      "integrate-head",
      `cannot read HEAD of ${directory}: ${gitOutput(result)}`,
    );
  }
  return head;
}

// EN: `owned_paths` of the bolt as committed at `ref` of the topic worktree, never as the work tree or the index holds
// EN: them: a merge in progress already carries the record of the bolt branch. No readable list owns nothing.
// RU: `owned_paths` болта из коммита `ref` worktree topic, а не из рабочего дерева или индекса: незавершенное слияние уже
// RU: содержит запись из ветки болта. Без читаемого списка болт не владеет ничем.
async function ownedPathsAt(
  run: GitRun,
  topic: ResolvedTopic,
  bolt: string,
  ref: string,
): Promise<string[]> {
  const file = `memory-bank/bolts/${bolt}/bolt.md`;
  const shown = await run(["show", `${ref}:${file}`], { cwd: topic.worktree });
  if (shown.status !== 0) {
    return [];
  }
  let owned: unknown;
  try {
    owned = FrontmatterDocument.parse(Buffer.from(shown.stdout, "utf8"), {
      file,
    }).get("owned_paths");
  } catch (error) {
    throw new RefusalError(
      `cannot read owned_paths of ${file} at ${ref}: ${formatError(error)}; nothing committed or removed`,
      { cause: error },
    );
  }
  return Array.isArray(owned)
    ? owned.filter((entry): entry is string => typeof entry === "string")
    : [];
}

// EN: Refuses (exit 3) changes of check configuration that `owned_paths` of the bolt at `ref` does not cover.
// RU: Отказывает (код 3) при изменениях конфигурации проверок, не покрытых `owned_paths` болта в `ref`.
async function assertCheckConfigsOwned(
  run: GitRun,
  topic: ResolvedTopic,
  bolt: string,
  changes: readonly Change[],
  ref = "HEAD",
): Promise<void> {
  const paths = changes.map((change) => change.path);
  if (uncoveredCheckConfigs(paths, []).length === 0) {
    return;
  }
  const uncovered = uncoveredCheckConfigs(
    paths,
    await ownedPathsAt(run, topic, bolt, ref),
  );
  if (uncovered.length > 0) {
    throw new RefusalError(
      `bolt ${bolt} changes check configuration outside its owned_paths: ${uncovered.map(oneLine).join(", ")}; revert the change or list the path in owned_paths of the bolt on ${topic.topic}; nothing committed or removed`,
    );
  }
}

type MergeOutcome =
  | { readonly kind: "merged" }
  | { readonly kind: "conflict"; readonly files: string[] };

// EN: Runs `git merge --no-ff` with the message; a started merge is aborted whatever failed. `--no-log` keeps a
// EN: `merge.log` setting from appending a shortlog after the trailers `Bolt:`/`Intent:`.
// RU: Выполняет `git merge --no-ff` с сообщением; начатое слияние отменяется при любой ошибке. `--no-log` не дает
// RU: настройке `merge.log` дописать shortlog после трейлеров `Bolt:`/`Intent:`.
async function mergeBranch(
  run: GitRun,
  topic: ResolvedTopic,
  branch: string,
  message: string,
): Promise<MergeOutcome> {
  const cwd = topic.worktree;
  const merged = await withPrivateFiles({ "message.txt": message }, (paths) =>
    run(
      [
        "merge",
        "--no-ff",
        "--no-edit",
        "--no-log",
        "--cleanup=verbatim",
        "-F",
        paths["message.txt"] ?? "",
        `refs/heads/${branch}`,
      ],
      { cwd },
    ),
  );
  if (merged.status === 0) {
    return { kind: "merged" };
  }
  const started =
    (await run(["rev-parse", "-q", "--verify", "MERGE_HEAD"], { cwd }))
      .status === 0;
  let files: string[] = [];
  if (started) {
    const unmerged = await run(
      ["diff", "--name-only", "--diff-filter=U", "-z"],
      { cwd },
    );
    files = unmerged.stdout.split("\0").filter((name) => name !== "");
    const aborted = await run(["merge", "--abort"], { cwd });
    if (aborted.status !== 0) {
      throw new AidlcError(
        "integrate-abort",
        `git merge --abort failed in ${cwd}: ${gitOutput(aborted)}; the merge of ${branch} is still in progress`,
      );
    }
  }
  if (files.length > 0) {
    return { kind: "conflict", files };
  }
  throw new RefusalError(
    `git merge of ${branch} into ${topic.topic} refused${started ? " (the started merge was aborted)" : ""}: ${gitOutput(merged)}`,
  );
}

interface Rollback {
  /** EN: The topic worktree is back on the pre-merge commit. RU: worktree topic вернулось к коммиту до слияния. */
  readonly restored: boolean;
  readonly text: string;
}

// EN: Returns the topic worktree to the pre-merge commit, but only while `HEAD` is the merge made by this run.
// RU: Возвращает worktree topic к коммиту до слияния, но только пока `HEAD` - слияние этого запуска.
async function rollback(
  run: GitRun,
  topic: ResolvedTopic,
  preMerge: string,
  merge: string,
): Promise<Rollback> {
  const head = await run(["rev-parse", "HEAD"], { cwd: topic.worktree });
  if (head.stdout.trim() !== merge) {
    return {
      restored: false,
      text: `HEAD of ${topic.worktree} is not the merge of this run; it was left as it is`,
    };
  }
  const reset = await run(["reset", "--hard", preMerge], {
    cwd: topic.worktree,
  });
  return reset.status === 0
    ? { restored: true, text: `${topic.worktree} was reset to ${preMerge}` }
    : {
        restored: false,
        text: `git reset --hard ${preMerge} failed in ${topic.worktree}: ${gitOutput(reset)}`,
      };
}

async function removeWork(
  environment: StartEnvironment,
  work: ResolvedWork & { readonly worktree: string },
  topic: ResolvedTopic,
): Promise<void> {
  await providerFor(work.provider, {
    config: environment.config,
    orca: environment.orca,
    root: environment.root,
  }).remove(
    {
      provider: work.provider,
      branch: work.branch,
      worktree: work.worktree,
      base_commit: work.baseCommit,
    },
    { target: `refs/heads/${topic.topic}` },
  );
}

// EN: Finishes a removal that stopped half way: the integration merge is in the topic branch and the branch has no
// EN: worktree, so the merged branch is deleted; a branch that holds commits the topic does not contain is refused.
// RU: Завершает остановленное на половине удаление: слияние интеграции есть в ветке topic, у ветки нет worktree,
// RU: поэтому слитая ветка удаляется; ветка с коммитами, которых нет в topic, отклоняется.
async function deleteMergedBranch(
  run: GitRun,
  topic: ResolvedTopic,
  branch: string,
): Promise<void> {
  const contained = await run(
    [
      "merge-base",
      "--is-ancestor",
      `refs/heads/${branch}`,
      `refs/heads/${topic.topic}`,
    ],
    { cwd: topic.worktree },
  );
  if (contained.status !== 0) {
    throw new RefusalError(
      `branch ${branch} has commits that ${topic.topic} does not contain; it is not deleted`,
    );
  }
  const deleted = await run(["branch", "-D", branch], { cwd: topic.worktree });
  if (deleted.status !== 0) {
    throw new RefusalError(
      `git branch -D ${branch} refused: ${gitOutput(deleted)}`,
    );
  }
}

interface Common {
  readonly intent: string;
  readonly target: IntegrationTarget;
  readonly topic: string;
  readonly branch: string;
}

// EN: Refuses (exit 3) while the bolt itself or a session bolt of the intent on the topic branch has a verify loop in a
// EN: phase other than `complete` or `aborted`; an unreadable or invalid state file is refused naming it.
// RU: Отказывает (код 3), пока у самого болта или у болта сессии интента в ветке topic цикл проверки находится в фазе,
// RU: отличной от `complete` и `aborted`; нечитаемый или неверный файл состояния отклоняется с указанием файла.
async function assertNoActiveLoop(
  topic: ResolvedTopic,
  options: Options,
  untouched: string,
): Promise<void> {
  const loops = await activeVerifyLoops(topic.worktree, options.intent, {
    select: (bolt) => bolt.id === options.target.id || bolt.session,
  });
  if (loops.length > 0) {
    throw new RefusalError(
      `bolt ${options.target.id} is not integrated while a verify loop of intent ${options.intent} is active: ${describeLoops(loops)}; conflicts are resolved and the bolt is integrated on the topic branch after the bolt is complete (phase complete or aborted); ${untouched}`,
    );
  }
}

// EN: Text of a conflicting integration: the files and the resolution procedure on the topic branch.
// RU: Текст конфликтующей интеграции: файлы и процедура разрешения в ветке topic.
function conflictText(
  options: Options,
  topic: ResolvedTopic,
  branch: string,
  files: readonly string[],
  preMerge: string,
): string {
  return [
    `merge of ${branch} into ${topic.topic} conflicts in: ${files.map(oneLine).join(", ")}; the merge was aborted and ${topic.worktree} is on ${preMerge}`,
    `resolve the conflicts on the topic branch ${topic.topic}, in the topic worktree ${topic.worktree}:`,
    `  1. git merge --no-ff --no-commit ${branch}`,
    "  2. resolve the conflicting files and stage them with git add",
    `  3. aidlc-git integrate --intent ${options.intent} --bolt ${options.target.id} --continue`,
  ].join("\n");
}

// EN: The integration of a session bolt: its work is already on the topic branch, so there is no merge; a bolt that is
// EN: not complete is refused (exit 3) and `--continue` is a usage error (exit 2).
// RU: Интеграция болта сессии: его работа уже в ветке topic, поэтому слияния нет; незавершенный болт отклоняется
// RU: (код 3), а `--continue` - ошибка использования (код 2).
async function integrateSession(
  options: Options,
  topic: ResolvedTopic,
  status: string | undefined,
  baseCommit: string | undefined,
): Promise<CommandOutcome> {
  const id = options.target.id;
  if (options.resume) {
    throw new UsageError(
      `bolt ${id} is a session bolt on the topic branch ${topic.topic}: session bolts have no merge, so there is nothing to continue`,
    );
  }
  if (status !== "complete") {
    throw new RefusalError(
      `bolt ${id} is not complete (status ${status ?? "missing"}); a session bolt is integrated by its completion commit on ${topic.topic}; nothing changed`,
    );
  }
  await assertNoActiveLoop(topic, options, "nothing changed");
  // EN: Topic commits since `base_commit` are judged against `owned_paths` of the record at `base_commit`.
  // RU: Коммиты topic после `base_commit` проверяются по `owned_paths` записи в `base_commit`.
  if (baseCommit !== undefined && baseCommit !== "") {
    await assertCheckConfigsOwned(
      defaultGitRun,
      topic,
      id,
      await branchChanges(defaultGitRun, topic.worktree, baseCommit, "HEAD"),
      baseCommit,
    );
  }
  const text = `bolt ${id} is a complete session bolt on ${topic.topic}: its work is on the topic branch, no merge is needed`;
  return {
    result: {
      result: {
        intent: options.intent,
        target: options.target,
        topic: topic.topic,
        branch: topic.topic,
        mode: "session",
        merge_commit: null,
        removed: false,
        paths: [],
      },
    },
    text,
  };
}

// EN: Removes the bolt worktree through its provider, or deletes the merged branch when it has no worktree.
// RU: Удаляет worktree болта через его провайдера либо удаляет слитую ветку, если у нее нет worktree.
async function removeIntegrated(
  environment: StartEnvironment,
  work: ResolvedWork,
  topic: ResolvedTopic,
): Promise<void> {
  if (work.worktree === undefined) {
    await deleteMergedBranch(defaultGitRun, topic, work.branch);
  } else {
    await removeWork(environment, { ...work, worktree: work.worktree }, topic);
  }
}

// EN: Text of the bolt branch and worktree that a rollback keeps.
// RU: Текст о ветке и worktree болта, которые откат сохраняет.
function keptText(work: ResolvedWork): string {
  return work.worktree === undefined
    ? `branch ${work.branch} is kept`
    : `branch ${work.branch} and worktree ${work.worktree} are kept`;
}

// EN: After the merge commit: checks that the topic contains the bolt branch, runs the suite on the merge (or records
// EN: its skip) and removes the bolt worktree and branch. A merge that does not contain the branch, fails the suite or
// EN: whose suite step throws is rolled back; a failed removal keeps the merge and says so.
// RU: После merge-коммита: проверяет, что topic содержит ветку болта, выполняет набор проверок на слиянии (или
// RU: записывает его пропуск) и удаляет worktree и ветку болта. Слияние, не содержащее ветку, не прошедшее набор или
// RU: с ошибкой шага набора, откатывается; неудачное удаление сохраняет слияние и сообщает об этом.
async function finishIntegration(
  environment: StartEnvironment,
  common: Common,
  work: ResolvedWork,
  topic: ResolvedTopic,
  preMerge: string,
  changes: readonly Change[],
  step: MergeSuite,
): Promise<CommandOutcome> {
  const run = defaultGitRun;
  const mergeCommit = await headOf(run, topic.worktree);
  if (!(await containedInTopic(topic, work.branch))) {
    const outcome = await rollback(run, topic, preMerge, mergeCommit);
    throw new AidlcError(
      "integrate-not-contained",
      `branch ${work.branch} is not an ancestor of ${topic.topic} after the merge ${mergeCommit}; ${outcome.text}; branch ${work.branch} is kept`,
    );
  }
  let suite: SuiteOutcome;
  try {
    suite = await suiteOnMerge(topic, mergeCommit, step);
  } catch (error) {
    throw await rollbackSuiteError(work, topic, preMerge, mergeCommit, error);
  }
  if (suite.result.status === "failed") {
    return rollbackFailedSuite(
      environment,
      common,
      work,
      topic,
      preMerge,
      suite,
    );
  }
  try {
    await removeIntegrated(environment, work, topic);
  } catch (error) {
    const text = `the merge ${mergeCommit} is committed in ${topic.topic}; only the removal remains: ${formatError(error)}; remove branch ${work.branch}${work.worktree === undefined ? "" : ` and worktree ${work.worktree}`} by hand or run the command again`;
    throw error instanceof RefusalError
      ? new RefusalError(text, { cause: error })
      : new AidlcError("integrate-remove", text, { cause: error });
  }
  return {
    result: {
      result: {
        ...common,
        mode: "local-merge",
        merge_commit: mergeCommit,
        removed: true,
        paths: changes.map((change) => ({
          kind: change.kind,
          path: change.path,
        })),
        suite: suiteSummary(suite.result),
      },
    },
    text: [
      `merge ${mergeCommit} of ${work.branch} into ${topic.topic}`,
      suiteLine(suite.result),
      `removed ${work.branch}${work.worktree === undefined ? "" : ` and ${work.worktree}`}`,
    ].join("\n"),
  };
}

// EN: The suite on the merge commit in the topic worktree: the configured commands run and their result is recorded,
// EN: or a skip given with `--skip-suite` is recorded with its reason. The commands come from `memory-bank/git.yaml` of
// EN: the topic commit before the merge (`mergeSuite`), so a merged bolt cannot change the suite that checks it.
// RU: Набор проверок на merge-коммите в worktree topic: настроенные команды выполняются и их результат записывается,
// RU: либо пропуск, заданный `--skip-suite`, записывается с причиной. Команды берутся из `memory-bank/git.yaml` коммита
// RU: topic до слияния (`mergeSuite`), поэтому сливаемый болт не может изменить набор, который его проверяет.
async function suiteOnMerge(
  topic: ResolvedTopic,
  mergeCommit: string,
  step: MergeSuite,
): Promise<SuiteOutcome> {
  const { commands } = step;
  if (step.skipReason !== undefined) {
    return {
      result: await recordSkippedSuite({
        cwd: topic.worktree,
        commit: mergeCommit,
        commands,
        reason: step.skipReason,
      }),
    };
  }
  await assertDispatchUnchanged(
    defaultGitRun,
    topic.worktree,
    step.preMerge,
    mergeCommit,
  );
  return runAndRecordSuite({
    cwd: topic.worktree,
    commit: mergeCommit,
    commands,
    env: step.env,
  });
}

// EN: Returns the topic branch to the pre-merge commit through `rollback` and gives the text that names `heading`, the
// EN: rollback and the bolt branch and worktree that stay. A rollback that did not restore the pre-merge commit is an
// EN: error (exit 1) that says where the merge is.
// RU: Возвращает ветку topic к коммиту до слияния через `rollback` и дает текст с `heading`, результатом отката и
// RU: сохраняемыми веткой и worktree болта. Откат, не восстановивший коммит до слияния, - ошибка (код 1), сообщающая,
// RU: где находится слияние.
async function revertMerge(
  work: ResolvedWork,
  topic: ResolvedTopic,
  preMerge: string,
  mergeCommit: string,
  heading: string,
  cause?: unknown,
): Promise<string> {
  const reverted = await rollback(defaultGitRun, topic, preMerge, mergeCommit);
  const text = `${heading}\n${reverted.text}; ${keptText(work)}`;
  if (!reverted.restored) {
    throw new AidlcError("integrate-suite-rollback", text, { cause });
  }
  return text;
}

// EN: A failed suite: the topic branch returns to the pre-merge commit, the bolt worktree and branch stay, and the
// EN: outcome is a refusal (exit 3) that names the failed command.
// RU: Неудачный набор: ветка topic возвращается к коммиту до слияния, worktree и ветка болта остаются, а результат -
// RU: отказ (код 3) с названием упавшей команды.
async function rollbackFailedSuite(
  environment: StartEnvironment,
  common: Common,
  work: ResolvedWork,
  topic: ResolvedTopic,
  preMerge: string,
  suite: SuiteOutcome,
): Promise<CommandOutcome> {
  const text = await revertMerge(
    work,
    topic,
    preMerge,
    suite.result.commit,
    suiteFailureText(suite),
  );
  environment.logger.error(text);
  return {
    exitCode: GIT_EXIT.REFUSED,
    result: {
      problems: [text],
      result: {
        ...common,
        mode: "local-merge",
        merge_commit: null,
        removed: false,
        suite: suiteSummary(suite.result),
      },
    },
  };
}

// EN: An error thrown by the suite step after the merge is handled like a failed suite: the topic branch returns to the
// EN: pre-merge commit and the bolt worktree and branch stay, so a rerun merges again and runs the suite before the
// EN: removal. Returns the error to throw, which names the error and keeps its exit code.
// RU: Ошибка, выброшенная шагом набора после слияния, обрабатывается как неудачный набор: ветка topic возвращается к
// RU: коммиту до слияния, worktree и ветка болта остаются, поэтому повторный запуск снова сливает и выполняет набор до
// RU: удаления. Возвращает ошибку для выброса с текстом ошибки и ее кодом завершения.
async function rollbackSuiteError(
  work: ResolvedWork,
  topic: ResolvedTopic,
  preMerge: string,
  mergeCommit: string,
  error: unknown,
): Promise<Error> {
  const text = await revertMerge(
    work,
    topic,
    preMerge,
    mergeCommit,
    `suite step on ${mergeCommit} raised an error: ${formatError(error)}`,
    error,
  );
  return new AidlcError("integrate-suite-error", text, {
    cause: error,
    exitCode: exitCodeOf(error),
  });
}

// EN: Every commit of `MERGE_HEAD` of the work tree, one per merged head; empty when no merge is in progress.
// RU: Все коммиты `MERGE_HEAD` рабочего дерева, по одному на сливаемую вершину; пусто, если слияние не выполняется.
async function readMergeHeads(cwd: string): Promise<string[]> {
  const located = await defaultGitRun(
    ["rev-parse", "--git-path", "MERGE_HEAD"],
    { cwd },
  );
  const path = located.stdout.trim();
  if (located.status !== 0 || path === "") {
    throw new RefusalError(
      `cannot locate MERGE_HEAD of ${cwd}: ${gitOutput(located)}`,
    );
  }
  let text: string;
  try {
    text = await readFile(resolve(cwd, path), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw new RefusalError(
      `cannot read MERGE_HEAD of ${cwd}: ${formatError(error)}`,
      { cause: error },
    );
  }
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
}

// EN: `integrate --continue`: commits the merge of the bolt branch that is in progress in the topic worktree and was
// EN: resolved by hand, as the integration merge with the trailers, then removes the bolt worktree and branch. Refuses
// EN: (exit 3) without a merge in progress, with a `MERGE_HEAD` other than exactly the bolt tip (also one that holds
// EN: more heads), with unmerged paths or with unstaged or untracked changes; the merge in progress is never touched
// EN: by a refusal.
// RU: `integrate --continue`: коммитит незавершенное слияние ветки болта в worktree topic, разрешенное вручную, как
// RU: слияние интеграции с трейлерами, затем удаляет worktree и ветку болта. Отказывает (код 3) без незавершенного
// RU: слияния, при `MERGE_HEAD`, отличном ровно от вершины болта (в том числе содержащем несколько вершин), при
// RU: неслитых путях или при непроиндексированных либо неотслеживаемых изменениях; отказ никогда не трогает
// RU: незавершенное слияние.
async function continueMerge(
  environment: StartEnvironment,
  options: Options,
  topic: ResolvedTopic,
  work: ResolvedWork,
  common: Common,
  step: SuiteStep,
): Promise<CommandOutcome> {
  const run = defaultGitRun;
  const cwd = topic.worktree;
  const kept = "nothing committed or removed";
  const mergeHeads = await readMergeHeads(cwd);
  const mergeHead = mergeHeads[0];
  if (mergeHead === undefined) {
    throw new RefusalError(
      `no merge is in progress in the topic worktree ${cwd}; start it with git merge --no-ff --no-commit ${work.branch}, resolve the conflicts, stage them with git add and run --continue again; ${kept}`,
    );
  }
  const tip = (
    await run(
      ["rev-parse", "--verify", "--quiet", `refs/heads/${work.branch}`],
      { cwd },
    )
  ).stdout.trim();
  if (mergeHeads.length > 1) {
    throw new RefusalError(
      `the merge in progress in ${cwd} merges ${String(mergeHeads.length)} commits (${mergeHeads.join(", ")}); an integration merges only the tip ${tip} of ${work.branch}; ${kept}`,
    );
  }
  if (mergeHead !== tip) {
    throw new RefusalError(
      `the merge in progress in ${cwd} has MERGE_HEAD ${mergeHead}, not the tip ${tip} of ${work.branch}; ${kept}`,
    );
  }
  const unmerged = await run(["diff", "--name-only", "--diff-filter=U", "-z"], {
    cwd,
  });
  if (unmerged.status !== 0) {
    throw new RefusalError(
      `cannot read the unmerged paths of ${cwd}: ${gitOutput(unmerged)}; ${kept}`,
    );
  }
  const conflicts = unmerged.stdout.split("\0").filter((name) => name !== "");
  if (conflicts.length > 0) {
    throw new RefusalError(
      `the merge in progress in ${cwd} has unmerged paths: ${conflicts.map(oneLine).join(", ")}; resolve them and stage them with git add; ${kept}`,
    );
  }
  const unrelated = (await statusEntries(run, cwd)).filter(
    (entry) => entry.code === "??" || entry.code[1] !== " ",
  );
  if (unrelated.length > 0) {
    throw new RefusalError(
      `the topic worktree ${cwd} has changes that are not part of the staged merge: ${unrelated.map((entry) => oneLine(entry.path)).join(", ")}; stage what belongs to the resolution and remove the rest; ${kept}`,
    );
  }
  if (work.worktree !== undefined) {
    await assertClean(run, work.worktree, "work worktree");
  }
  const changes = await stagedChanges(run, cwd, []);
  await assertCheckConfigsOwned(run, topic, options.target.id, changes);
  const message = assertGeneratedMergeRequest(
    renderIntegrationMessage({
      ...common,
      ...(options.summary === undefined ? {} : { summary: options.summary }),
      changes,
    }),
    environment.config,
  );
  const preMerge = await headOf(run, cwd);
  const suite = await mergeSuite(topic, preMerge, step);
  const committed = await withPrivateFiles(
    { "message.txt": message },
    (paths) =>
      run(
        [
          "commit",
          "--no-edit",
          "--cleanup=verbatim",
          "-F",
          paths["message.txt"] ?? "",
        ],
        { cwd },
      ),
  );
  if (committed.status !== 0) {
    throw new RefusalError(
      `git commit of the resolved merge refused in ${cwd}: ${gitOutput(committed)}; the merge is still in progress`,
    );
  }
  return finishIntegration(
    environment,
    common,
    work,
    topic,
    preMerge,
    changes,
    suite,
  );
}

async function integrate(
  context: CommandContext,
  deps: GitCliDeps,
  options: Options,
): Promise<CommandOutcome> {
  const run = defaultGitRun;
  const environment = await openEnvironment(context, deps);
  const { config } = environment;
  const step: SuiteStep = { env: context.env, skipReason: options.skipSuite };
  // EN: With `bolt_integration: pr` the bolt is integrated through the MR/PR, so no merge is committed locally.
  // RU: При `bolt_integration: pr` болт интегрируется через MR/PR, поэтому локально слияние не коммитится.
  if (options.resume && config.bolt_integration === "pr") {
    throw new RefusalError(
      "integrate --continue is refused with bolt_integration: pr: the bolt is integrated through the MR/PR, not by a local merge commit; the merge in progress, if any, is left untouched; nothing committed or removed",
    );
  }
  const topic = await resolveTopicWorktree(
    environment,
    options.intent,
    options.target,
  );
  // EN: A session bolt records the topic branch as its branch: it has no merge.
  // RU: Болт сессии записывает ветку topic как свою ветку: слияния у него нет.
  const session = await readBoltRecord(topic.worktree, options.target.id);
  if (
    session?.intent === options.intent &&
    session.git?.["branch"] === topic.topic
  ) {
    const base = session.git["base_commit"];
    return integrateSession(
      options,
      topic,
      session.status,
      typeof base === "string" ? base : undefined,
    );
  }
  const resolved = await resolveWorkBranch(
    environment,
    options.intent,
    options.target,
    topic,
  );
  if ("state" in resolved) {
    // EN: The work branch is gone and the integration merge is in the topic branch: nothing is merged or removed.
    // RU: Рабочей ветки нет, слияние интеграции есть в ветке topic: ничего не сливается и не удаляется.
    const text = `${options.target.kind} ${options.target.id} is already integrated (merge ${resolved.integratedCommit}); work branch ${resolved.branch} no longer exists`;
    if (options.resume) {
      throw new RefusalError(`${text}; there is no merge to continue`);
    }
    return {
      result: {
        result: {
          intent: options.intent,
          target: options.target,
          topic: topic.topic,
          branch: resolved.branch,
          mode: "local-merge",
          merge_commit: resolved.integratedCommit,
          removed: true,
          paths: [],
          message: text,
        },
      },
      text,
    };
  }
  const work = resolved;
  if (
    work.worktree !== undefined &&
    samePath(environment.root, work.worktree)
  ) {
    throw new RefusalError(
      `the current tree ${work.worktree} is the worktree of ${work.branch}; run the command from another worktree`,
    );
  }
  const common: Common = {
    intent: options.intent,
    target: options.target,
    topic: topic.topic,
    branch: work.branch,
  };
  if (options.resume) {
    await assertNoActiveLoop(
      topic,
      options,
      `the merge in progress in ${topic.worktree}, if any, is left untouched`,
    );
    return continueMerge(environment, options, topic, work, common, step);
  }
  await assertNoActiveLoop(topic, options, "nothing merged");
  if (work.worktree !== undefined) {
    await assertClean(run, work.worktree, "work worktree");
  } else if (config.bolt_integration === "pr") {
    throw new RefusalError(
      `work branch ${work.branch} has no worktree in git worktree list; nothing merged`,
    );
  }
  if (config.bolt_integration === "pr") {
    await assertClean(run, topic.worktree, "topic worktree");
    const changes = await branchChanges(
      run,
      topic.worktree,
      `refs/heads/${topic.topic}`,
      `refs/heads/${work.branch}`,
    );
    if (changes.length === 0) {
      throw new RefusalError(
        `nothing to integrate: branch ${work.branch} has no changes against ${topic.topic}`,
      );
    }
    await assertCheckConfigsOwned(run, topic, options.target.id, changes);
    assertGeneratedMergeRequest(
      renderIntegrationMessage({
        ...common,
        ...(options.summary === undefined ? {} : { summary: options.summary }),
        changes,
      }),
      config,
    );
    const { title, body } = renderPullRequest({
      ...common,
      ...(options.summary === undefined ? {} : { summary: options.summary }),
      breaking: options.breaking,
      verification: options.verification,
      changes,
    });
    assertGeneratedMergeRequest(`${title}\n\n${body}`, config, "MR/PR text");
    return {
      result: {
        result: {
          ...common,
          mode: "pr",
          title,
          body,
        },
      },
      text: `${title}\n\n${body}`,
    };
  }
  const contained = await containedInTopic(topic, work.branch);
  const merged = await integrationMerge(options.intent, options.target, topic);
  if (merged !== null && contained) {
    await assertClean(run, topic.worktree, "topic worktree");
    const tip = await headOf(run, topic.worktree);
    const preMerge = (
      await run(["rev-parse", `${merged}^1`], { cwd: topic.worktree })
    ).stdout.trim();
    await assertCheckConfigsOwned(
      run,
      topic,
      options.target.id,
      await branchChanges(run, topic.worktree, preMerge, merged),
      preMerge,
    );
    const suiteStep = await mergeSuite(topic, preMerge, step);
    if (step.skipReason === undefined) {
      await assertDispatchUnchanged(run, topic.worktree, preMerge, tip);
    }
    const passing =
      step.skipReason === undefined
        ? await passingSuiteResult(topic.worktree, tip)
        : undefined;
    const suite =
      passing === undefined
        ? await suiteOnMerge(topic, tip, suiteStep)
        : { result: passing };
    if (suite.result.status === "failed") {
      const text = `${suiteFailureText(suite)}; ${keptText(work)}`;
      return {
        exitCode: GIT_EXIT.REFUSED,
        result: {
          problems: [text],
          result: {
            ...common,
            merge_commit: tip,
            removed: false,
            suite: suiteSummary(suite.result),
          },
        },
      };
    }
    await removeIntegrated(environment, work, topic);
    return {
      result: {
        result: {
          ...common,
          mode: "local-merge",
          merge_commit: tip,
          removed: true,
          paths: [],
          suite: suiteSummary(suite.result),
        },
      },
      text: `${options.target.kind} ${options.target.id} was already merged by ${merged}; removed ${work.branch}${work.worktree === undefined ? "" : ` and ${work.worktree}`}`,
    };
  }
  if (contained) {
    throw new RefusalError(
      `nothing to integrate: branch ${work.branch} has no commits that ${topic.topic} does not contain, and no integration merge with the trailer Bolt: ${options.target.id} is reachable from ${topic.topic}; if the merge was committed by hand without the trailers, reset ${topic.topic} to the first parent of that merge commit, merge again with git merge --no-ff --no-commit ${work.branch} and run aidlc-git integrate --intent ${options.intent} --bolt ${options.target.id} --continue; branch and worktree are kept`,
    );
  }
  await assertClean(run, topic.worktree, "topic worktree");
  const changes = await branchChanges(
    run,
    topic.worktree,
    `refs/heads/${topic.topic}`,
    `refs/heads/${work.branch}`,
  );
  if (changes.length === 0) {
    throw new RefusalError(
      `nothing to integrate: branch ${work.branch} has no changes against ${topic.topic}`,
    );
  }
  await assertCheckConfigsOwned(run, topic, options.target.id, changes);
  const message = assertGeneratedMergeRequest(
    renderIntegrationMessage({
      ...common,
      ...(options.summary === undefined ? {} : { summary: options.summary }),
      changes,
    }),
    config,
  );
  if (work.worktree === undefined) {
    throw new RefusalError(
      `work branch ${work.branch} has no worktree in git worktree list; nothing merged`,
    );
  }
  const preMerge = await headOf(run, topic.worktree);
  const suite = await mergeSuite(topic, preMerge, step);
  const merge = await mergeBranch(run, topic, work.branch, message);
  if (merge.kind === "conflict") {
    const text = conflictText(
      options,
      topic,
      work.branch,
      merge.files,
      preMerge,
    );
    context.logger.error(text);
    return {
      exitCode: GIT_EXIT.CONFLICT,
      result: { problems: [text], result: { conflicts: merge.files } },
    };
  }
  return finishIntegration(
    environment,
    common,
    work,
    topic,
    preMerge,
    changes,
    suite,
  );
}

// EN: `--skip-suite` and `--reason`: a skip is refused (exit 3) under the worker role before anything else, so only a
// EN: developer at the terminal can skip; a skip without a non-blank reason and a reason without a skip are usage
// EN: errors (exit 2). Returns the trimmed reason of a skip, `undefined` when the suite runs.
// RU: `--skip-suite` и `--reason`: пропуск отклоняется (код 3) под ролью рабочего раньше всего прочего, поэтому
// RU: пропустить набор может только разработчик в терминале; пропуск без непустой причины и причина без пропуска -
// RU: ошибки использования (код 2). Возвращает причину пропуска без краевых пробелов, `undefined`, если набор
// RU: выполняется.
function parseSkipSuite(context: CommandContext): string | undefined {
  const skip = context.getFlag("skip-suite");
  const reason = context.getString("reason");
  if (!skip) {
    if (reason !== undefined) {
      throw new UsageError("--reason is accepted only with --skip-suite");
    }
    return undefined;
  }
  if (isWorkerRole(context.env)) {
    throw new RefusalError(
      `--skip-suite is refused under the worker role (${workerRoleText(context.env)}): only a developer at the terminal may skip the suite; nothing merged`,
    );
  }
  const text = reason?.trim() ?? "";
  if (text === "") {
    throw new UsageError(
      "--skip-suite requires --reason <text> with a non-blank reason; nothing merged",
    );
  }
  return text;
}

function parseOptions(context: CommandContext): Options {
  // EN: `--stage` is a removed form: it is refused with guidance before any other check, also next to `--bolt`.
  // RU: `--stage` - удаленная форма: она отклоняется с подсказкой до любой другой проверки, в том числе рядом с `--bolt`.
  if (context.getString("stage") !== undefined) {
    throw new UsageError(stageBranchesRemoved(context.getString("intent")));
  }
  const intent = assertIdentifier(context.requireString("intent"), "intent id");
  const bolt = context.getString("bolt");
  if (bolt === undefined) {
    throw new UsageError("missing required option --bolt");
  }
  const target: IntegrationTarget = {
    kind: "bolt",
    id: assertIdentifier(bolt, "bolt id"),
  };
  const summary = context.getString("summary")?.trim();
  return {
    intent,
    target,
    summary: summary === undefined || summary === "" ? undefined : summary,
    breaking: context.getStrings("breaking"),
    verification: context.getStrings("verification"),
    resume: context.getFlag("continue"),
    skipSuite: parseSkipSuite(context),
  };
}

export function createIntegrateCommand(deps: GitCliDeps): CommandSpec {
  return {
    name: "integrate",
    summary:
      "Merge a bolt branch into the topic branch with one --no-ff merge commit",
    options: {
      intent: {
        type: "string",
        description: "Intent id",
        valueName: "intent-id",
      },
      stage: {
        type: "string",
        description: "Removed: stage branches no longer exist",
        valueName: "inception|operations",
        hidden: true,
      },
      bolt: {
        type: "string",
        description: "Bolt to integrate",
        valueName: "bolt-id",
      },
      continue: {
        type: "boolean",
        description:
          "Commit the merge of the bolt branch resolved by hand in the topic worktree",
      },
      summary: {
        type: "string",
        description: "Summary paragraph of the message",
        valueName: "text",
      },
      breaking: {
        type: "string",
        multiple: true,
        description: "Breaking change for the MR/PR (bolt_integration: pr)",
        valueName: "text",
      },
      verification: {
        type: "string",
        multiple: true,
        description: "Verification step for the MR/PR (bolt_integration: pr)",
        valueName: "text",
      },
      "skip-suite": {
        type: "boolean",
        description:
          "Merge without running the suite; requires --reason, refused under the worker role",
      },
      reason: {
        type: "string",
        description: "Reason of --skip-suite, recorded with the suite result",
        valueName: "text",
      },
    },
    run: (context) => {
      const options = parseOptions(context);
      return refusing(context, () => integrate(context, deps, options));
    },
  };
}
