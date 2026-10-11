import { existsSync, lstatSync, realpathSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import type {
  CommandContext,
  CommandOutcome,
  CommandSpec,
} from "../../shared/cli.js";
import { AidlcError, UsageError, formatError } from "../../shared/errors.js";
import { GIT_EXIT } from "../../shared/exit-codes.js";
import { RefusalError } from "../errors.js";
import type { GitConfig } from "../config/config.js";
import { assertGeneratedMergeRequest } from "../finish/pull-request-file.js";
import { assertIdentifier } from "../ids/ids.js";
import { oneLine, type Change } from "../messages/changes.js";
import { branchChanges, stagedChanges } from "../messages/diff.js";
import {
  assertValidMessage,
  renderIntegrationMessage,
  renderIntegrationRecordMessage,
  renderPullRequest,
  type IntegrationTarget,
} from "../messages/templates.js";
import { appendGitEvent } from "../state/git-events.js";
import { writeGitBlock } from "../state/git-state.js";
import { defaultGitRun } from "../worktree/git-run.js";
import { providerFor } from "../worktree/select.js";
import type { GitRun } from "../worktree/types.js";
import { refusing } from "./common.js";
import {
  gitOutput,
  literalPathspec,
  statusEntries,
  withPrivateFiles,
} from "./commit-files.js";
import {
  recordedIntegration,
  resolveTopicWorktree,
  resolveWorkBranch,
  type ResolvedTopic,
  type ResolvedWork,
} from "./integrate-resolve.js";
import {
  eventTimestamp,
  openEnvironment,
  type GitCliDeps,
  type StartEnvironment,
} from "./start-context.js";

// EN: Returns the config whose commit types include `docs`: the tool-generated record subject `docs(<unit>): ...` is
// EN: exempt from the types rule; forbidden patterns and the other rules stay.
// RU: Возвращает конфигурацию, где типы коммитов включают `docs`: создаваемый инструментом заголовок записи
// RU: `docs(<unit>): ...` не проверяется по списку типов; запрещенные шаблоны и остальные правила действуют.
function withDocsType(config: GitConfig): GitConfig {
  return config.commit.types.includes("docs")
    ? config
    : {
        ...config,
        commit: { ...config.commit, types: [...config.commit.types, "docs"] },
      };
}

// EN: Command `integrate`: merges a work branch into the topic branch and removes it.
// RU: Команда `integrate`: сливает рабочую ветку в ветку topic и удаляет ее.

const INTENT_STAGES: readonly string[] = ["inception", "operations"];

interface Options {
  readonly intent: string;
  readonly target: IntegrationTarget;
  readonly summary: string | undefined;
  readonly breaking: string[];
  readonly verification: string[];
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

// EN: True when the path exists as a file, a directory or a link, also a dangling one.
// RU: Истина, если путь существует как файл, каталог или ссылка, в том числе висячая.
function linkExists(path: string): boolean {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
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

type MergeOutcome =
  | { readonly kind: "merged" }
  | { readonly kind: "conflict"; readonly files: string[] };

// EN: Runs `git merge --no-ff` with the message; a started merge is aborted whatever failed.
// RU: Выполняет `git merge --no-ff` с сообщением; начатое слияние отменяется при любой ошибке.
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

interface RecordFiles {
  /** EN: File that holds the recorded commit. RU: Файл с записанным коммитом. */
  readonly state: string;
  readonly log: string;
}

const recordFiles = (
  options: Options,
  unit: string | undefined,
): RecordFiles => {
  const intentDirectory = `memory-bank/intents/${options.intent}`;
  return options.target.kind === "bolt"
    ? {
        state: `memory-bank/bolts/${options.target.id}/bolt.md`,
        log: `${intentDirectory}/units/${unit ?? ""}/construction-log.md`,
      }
    : {
        state: `${intentDirectory}/requirements.md`,
        log: `${intentDirectory}/${options.target.id}-log.md`,
      };
};

// EN: Writes the integrated commit and the git event into the topic worktree and commits both. The record commit is
// EN: added to `ours` and the files that the run created to `created`, so that a failure can be rolled back.
// RU: Записывает интегрированный коммит и событие git в worktree topic и коммитит оба файла. Коммит записи добавляется
// RU: в `ours`, а созданные запуском файлы - в `created`, чтобы сбой можно было откатить.
async function recordIntegration(
  environment: StartEnvironment,
  options: Options,
  work: ResolvedWork & { readonly worktree: string },
  topic: ResolvedTopic,
  mergeCommit: string,
  ours: string[],
  created: string[],
): Promise<{ commit: string; changes: Change[] }> {
  const run = defaultGitRun;
  const files = recordFiles(options, work.unit);
  const state = join(topic.worktree, files.state);
  const log = join(topic.worktree, files.log);
  if (!existsSync(state)) {
    throw new RefusalError(
      `${state} does not exist in the topic worktree; the integration cannot be recorded`,
    );
  }
  const key =
    options.target.kind === "bolt"
      ? "integrated_commit"
      : `${options.target.id}_integrated_commit`;
  await writeGitBlock(state, { [key]: mergeCommit });
  if (!linkExists(log)) {
    created.push(log);
  }
  await appendGitEvent(log, {
    timestamp: eventTimestamp(environment),
    event:
      options.target.kind === "bolt" ? "bolt-integrated" : "stage-integrated",
    branch: work.branch,
    worktree: work.worktree,
    commit: mergeCommit,
  });
  const pathspecs = [files.state, files.log].map(literalPathspec);
  const added = await run(["add", "--", ...pathspecs], { cwd: topic.worktree });
  if (added.status !== 0) {
    throw new RefusalError(`git add refused: ${gitOutput(added)}`);
  }
  const changes = await stagedChanges(run, topic.worktree, pathspecs);
  const message = assertValidMessage(
    renderIntegrationRecordMessage({
      intent: options.intent,
      ...(work.unit === undefined ? {} : { unit: work.unit }),
      target: options.target,
      changes,
    }),
    withDocsType(environment.config),
  );
  const committed = await withPrivateFiles(
    { "message.txt": message },
    (paths) =>
      run(
        [
          "commit",
          "--cleanup=verbatim",
          "--no-edit",
          "-F",
          paths["message.txt"] ?? "",
        ],
        { cwd: topic.worktree },
      ),
  );
  if (committed.status !== 0) {
    throw new RefusalError(
      `git commit of the integration record refused: ${gitOutput(committed)}`,
    );
  }
  const commit = await headOf(run, topic.worktree);
  ours.push(commit);
  return { commit, changes };
}

// EN: Returns the topic worktree to the pre-merge commit, but only while `HEAD` is a commit made by this run, and
// EN: removes the files that the run created.
// RU: Возвращает worktree topic к коммиту до слияния, но только пока `HEAD` - коммит этого запуска, и удаляет файлы,
// RU: созданные запуском.
async function rollback(
  run: GitRun,
  topic: ResolvedTopic,
  preMerge: string,
  ours: readonly string[],
  created: readonly string[],
): Promise<string> {
  const head = await run(["rev-parse", "HEAD"], { cwd: topic.worktree });
  if (!ours.includes(head.stdout.trim())) {
    return `HEAD of ${topic.worktree} is not a commit of this run; it was left as it is`;
  }
  const reset = await run(["reset", "--hard", preMerge], {
    cwd: topic.worktree,
  });
  for (const file of created) {
    await rm(file, { force: true });
  }
  return reset.status === 0
    ? `${topic.worktree} was reset to ${preMerge}`
    : `git reset --hard ${preMerge} failed in ${topic.worktree}: ${gitOutput(reset)}`;
}

// EN: Refuses (exit 3) while the record files of the topic worktree differ from its HEAD: a record that is only a
// EN: working-tree change is not a finished integration, so the work branch and worktree stay.
// RU: Отказывает (код 3), пока файлы записи в worktree topic отличаются от его HEAD: запись, существующая только как
// RU: изменение рабочего дерева, не завершенная интеграция, поэтому рабочая ветка и worktree остаются.
async function assertRecordCommitted(
  run: GitRun,
  topic: ResolvedTopic,
  options: Options,
  work: ResolvedWork,
): Promise<void> {
  const files = recordFiles(options, work.unit);
  const entries = await statusEntries(run, topic.worktree);
  const pending = entries.filter(
    (entry) => entry.path === files.state || entry.path === files.log,
  );
  if (pending.length > 0) {
    throw new RefusalError(
      `the integration record of ${options.target.kind} ${options.target.id} is not committed in ${topic.worktree} (${pending.map((entry) => oneLine(entry.path)).join(", ")}); commit it first, nothing removed`,
    );
  }
}

// EN: Refuses (exit 3) before the merge when the file that holds the integration record is in neither the topic
// EN: worktree nor the work branch: the merge could not be recorded. Worktrees skipped by the search are named.
// RU: Отказывает (код 3) до слияния, если файла записи интеграции нет ни в worktree topic, ни в рабочей ветке:
// RU: слияние нельзя было бы записать. Пропущенные поиском worktree называются.
async function assertRecordReachable(
  run: GitRun,
  options: Options,
  work: ResolvedWork,
  topic: ResolvedTopic,
): Promise<void> {
  const state = recordFiles(options, work.unit).state;
  if (existsSync(join(topic.worktree, state))) {
    return;
  }
  const inBranch = await run(
    ["cat-file", "-e", `refs/heads/${work.branch}:${state}`],
    { cwd: topic.worktree },
  );
  if (inBranch.status === 0) {
    return;
  }
  const skipped =
    topic.skipped.length === 0
      ? ""
      : `; worktrees skipped because their record is unreadable: ${topic.skipped.join("; ")}`;
  throw new RefusalError(
    `${state} exists neither in the topic worktree ${topic.worktree} nor in ${work.branch}; the integration cannot be recorded, nothing merged${skipped}`,
  );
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

// EN: Finishes a removal that stopped half way: the record is committed and the branch has no worktree, so the merged
// EN: branch is deleted; a branch that holds commits the topic does not contain is refused.
// RU: Завершает остановленное на половине удаление: запись закоммичена, у ветки нет worktree, поэтому слитая ветка
// RU: удаляется; ветка с коммитами, которых нет в topic, отклоняется.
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

async function integrate(
  context: CommandContext,
  deps: GitCliDeps,
  options: Options,
): Promise<CommandOutcome> {
  const run = defaultGitRun;
  const environment = await openEnvironment(context, deps);
  const { config } = environment;
  const topic = await resolveTopicWorktree(
    environment,
    options.intent,
    options.target,
  );
  const resolved = await resolveWorkBranch(
    environment,
    options.intent,
    options.target,
    topic,
  );
  if ("state" in resolved) {
    // EN: The work branch is gone and the integration is recorded: nothing is merged, removed or deleted.
    // RU: Рабочей ветки нет, интеграция записана: ничего не сливается и не удаляется.
    return {
      result: {
        result: {
          intent: options.intent,
          target: options.target,
          topic: topic.topic,
          branch: resolved.branch,
          mode: "local-merge",
          merge_commit: resolved.integratedCommit,
          integrated_commit: resolved.integratedCommit,
          record_commit: null,
          removed: true,
          paths: [],
          message: `${options.target.kind} ${options.target.id} is already integrated (commit ${resolved.integratedCommit}); work branch ${resolved.branch} no longer exists`,
        },
      },
      text: `${options.target.kind} ${options.target.id} is already integrated (commit ${resolved.integratedCommit}); work branch ${resolved.branch} no longer exists`,
    };
  }
  const work = resolved;
  if (work.worktree !== undefined) {
    if (samePath(environment.root, work.worktree)) {
      throw new RefusalError(
        `the current tree ${work.worktree} is the worktree of ${work.branch}; run the command from another worktree`,
      );
    }
    await assertClean(run, work.worktree, "work worktree");
  } else if (config.bolt_integration === "pr") {
    throw new RefusalError(
      `work branch ${work.branch} has no worktree in git worktree list; nothing merged`,
    );
  }
  const common = {
    intent: options.intent,
    target: options.target,
    topic: topic.topic,
    branch: work.branch,
  };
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
  const integrated = await recordedIntegration(
    options.intent,
    options.target,
    topic,
  );
  if (integrated !== null) {
    await assertRecordCommitted(run, topic, options, work);
    if (work.worktree === undefined) {
      await deleteMergedBranch(run, topic, work.branch);
    } else {
      await removeWork(
        environment,
        { ...work, worktree: work.worktree },
        topic,
      );
    }
    return {
      result: {
        result: {
          ...common,
          mode: "local-merge",
          merge_commit: integrated,
          integrated_commit: integrated,
          record_commit: null,
          removed: true,
          paths: [],
        },
      },
      text: `${options.target.kind} ${options.target.id} was already merged by ${integrated}; removed ${work.branch}${work.worktree === undefined ? "" : ` and ${work.worktree}`}`,
    };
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
  const message = assertGeneratedMergeRequest(
    renderIntegrationMessage({
      ...common,
      ...(options.summary === undefined ? {} : { summary: options.summary }),
      changes,
    }),
    config,
  );
  await assertRecordReachable(run, options, work, topic);
  const preMerge = await headOf(run, topic.worktree);
  const merge = await mergeBranch(run, topic, work.branch, message);
  if (merge.kind === "conflict") {
    const text = `merge of ${work.branch} into ${topic.topic} conflicts in: ${merge.files.join(", ")}; the merge was aborted and ${topic.worktree} is on ${preMerge}`;
    context.logger.error(text);
    return {
      exitCode: GIT_EXIT.CONFLICT,
      result: { problems: [text], result: { conflicts: merge.files } },
    };
  }
  const mergeCommit = await headOf(run, topic.worktree);
  const workTree = work.worktree;
  if (workTree === undefined) {
    throw new AidlcError(
      "integrate-state",
      `work branch ${work.branch} lost its worktree during the merge`,
    );
  }
  const ours = [mergeCommit];
  const created: string[] = [];
  let record: { commit: string; changes: Change[] };
  try {
    const contained = await run(
      [
        "merge-base",
        "--is-ancestor",
        `refs/heads/${work.branch}`,
        `refs/heads/${topic.topic}`,
      ],
      { cwd: topic.worktree },
    );
    if (contained.status !== 0) {
      throw new AidlcError(
        "integrate-not-contained",
        `branch ${work.branch} is not an ancestor of ${topic.topic} after the merge`,
      );
    }
    record = await recordIntegration(
      environment,
      options,
      { ...work, worktree: workTree },
      topic,
      mergeCommit,
      ours,
      created,
    );
  } catch (error) {
    const outcome = await rollback(run, topic, preMerge, ours, created);
    throw new AidlcError(
      "integrate-record",
      `cannot record the integration of ${work.branch}: ${formatError(error)}; ${outcome}; branch ${work.branch} and worktree ${workTree} are kept`,
      { cause: error },
    );
  }
  try {
    await removeWork(environment, { ...work, worktree: workTree }, topic);
  } catch (error) {
    const text = `the merge ${mergeCommit} and the record ${record.commit} are committed in ${topic.topic}; only the removal remains: ${formatError(error)}; remove branch ${work.branch} and worktree ${workTree} by hand or run the command again`;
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
        integrated_commit: mergeCommit,
        record_commit: record.commit,
        removed: true,
        paths: changes.map((change) => ({
          kind: change.kind,
          path: change.path,
        })),
      },
    },
    text: [
      `merge ${mergeCommit} of ${work.branch} into ${topic.topic}`,
      `record ${record.commit}`,
      `removed ${work.branch} and ${workTree}`,
    ].join("\n"),
  };
}

function parseOptions(context: CommandContext): Options {
  const intent = assertIdentifier(context.requireString("intent"), "intent id");
  const stage = context.getString("stage");
  const bolt = context.getString("bolt");
  if ((stage === undefined) === (bolt === undefined)) {
    throw new UsageError("exactly one of --stage and --bolt is required");
  }
  let target: IntegrationTarget;
  if (stage !== undefined) {
    if (!INTENT_STAGES.includes(stage)) {
      throw new UsageError(
        `invalid --stage "${stage}": expected inception or operations (construction branches are integrated per bolt)`,
      );
    }
    target = { kind: "stage", id: stage };
  } else {
    target = { kind: "bolt", id: assertIdentifier(bolt ?? "", "bolt id") };
  }
  const summary = context.getString("summary")?.trim();
  return {
    intent,
    target,
    summary: summary === undefined || summary === "" ? undefined : summary,
    breaking: context.getStrings("breaking"),
    verification: context.getStrings("verification"),
  };
}

export function createIntegrateCommand(deps: GitCliDeps): CommandSpec {
  return {
    name: "integrate",
    summary: "Merge a work branch into the topic branch with --no-ff",
    options: {
      intent: {
        type: "string",
        description: "Intent id",
        valueName: "intent-id",
      },
      stage: {
        type: "string",
        description: "Stage to integrate",
        valueName: "inception|operations",
      },
      bolt: {
        type: "string",
        description: "Bolt to integrate",
        valueName: "bolt-id",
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
    },
    run: (context) => {
      const options = parseOptions(context);
      return refusing(context, () => integrate(context, deps, options));
    },
  };
}
