import { stat } from "node:fs/promises";
import { join } from "node:path";
import type {
  CommandContext,
  CommandOutcome,
  CommandSpec,
} from "../../shared/cli.js";
import { UsageError } from "../../shared/errors.js";
import { RefusalError } from "../errors.js";
import {
  assertNotWorkerRole,
  defaultPrRunner,
  DeliveryStepError,
  processError,
  runCall,
  type PrRunner,
} from "../finish/delivery-report.js";
import {
  listOpenMergeRequests,
  remoteRefs,
  ToolReadError,
} from "../finish/pr-merge.js";
import {
  assertPrTool,
  buildPublishPlan,
  findOversizedStep,
  formatCommand,
  MAX_ARGV_ELEMENT_BYTES,
  type PublishMergeRequest,
  type PublishStep,
} from "../finish/publish-plan.js";
import {
  mergeRequestPath,
  readMergeRequestFile,
  type MergeRequestSelector,
} from "../finish/pull-request-file.js";
import {
  assertSemver,
  hotfixBranch,
  parseSemver,
  releaseBranch,
  versionTag,
} from "../finish/semver.js";
import { assertIdentifier, validateSlug } from "../ids/ids.js";
import { listGitWorktrees } from "../worktree/git-provider.js";
import { defaultGitRun } from "../worktree/git-run.js";
import { assertRefName } from "../worktree/refs.js";
import { refusing } from "./common.js";
import {
  openEnvironment,
  readIntentGit,
  refExists,
  type GitCliDeps,
  type StartEnvironment,
} from "./start-context.js";

// EN: Command `publish`: pushes the branch (and the tag) and opens the MR/PR from the prepared files.
// RU: Команда `publish`: отправляет ветку (и тег) и открывает MR/PR по подготовленным файлам.

const MAIN_BRANCH = "main";

type Selection =
  | { readonly kind: "topic"; readonly intent: string }
  | { readonly kind: "release"; readonly version: string }
  | { readonly kind: "hotfix"; readonly name: string };

// EN: Exactly one selector is required (exit 2).
// RU: Требуется ровно один селектор (код 2).
function selectionOf(context: CommandContext): Selection {
  const intent = context.getString("intent");
  const release = context.getString("release");
  const hotfix = context.getString("hotfix");
  const given = [intent, release, hotfix].filter(
    (value) => value !== undefined,
  );
  if (given.length !== 1) {
    throw new UsageError(
      "publish needs exactly one of --intent <intent-id>, --release <version> or --hotfix <name>",
    );
  }
  if (intent !== undefined) {
    return { kind: "topic", intent: assertIdentifier(intent, "intent id") };
  }
  if (release !== undefined) {
    return { kind: "release", version: release };
  }
  return { kind: "hotfix", name: validateSlug(hotfix ?? "", "hotfix name") };
}

interface Prepared {
  readonly source: string;
  readonly tag: string | undefined;
  readonly worktree: string;
  readonly requests: readonly PublishMergeRequest[];
}

// EN: The `run ...` hint of the command that writes the file of the selection.
// RU: Подсказка `run ...` с командой, которая записывает файл выбранного объекта.
function hintOf(selection: Selection): string {
  switch (selection.kind) {
    case "topic":
      return `pr prepare --intent ${selection.intent}`;
    case "release":
      return `release finish --version ${selection.version}`;
    case "hotfix":
      return `hotfix finish --version <version> --name ${selection.name}`;
  }
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return false;
    }
    throw error;
  }
}

// EN: Source branch, worktree, prepared files and tag of the selection, checked against the repository.
// EN: Nothing is changed and no remote is contacted.
// RU: Ветка-источник, worktree, подготовленные файлы и тег выбранного объекта, сверенные с репозиторием.
// RU: Ничего не меняется, к удаленному репозиторию обращений нет.
async function prepare(
  environment: StartEnvironment,
  selection: Selection,
): Promise<Prepared> {
  const { root, config } = environment;
  let source: string;
  if (selection.kind === "topic") {
    source = (await readIntentGit(environment, selection.intent)).topic;
  } else if (selection.kind === "release") {
    source = releaseBranch(selection.version);
  } else {
    source = hotfixBranch(selection.name);
  }
  await assertRefName(source, "source branch");
  if (config.protected_branches.includes(source)) {
    throw new RefusalError(
      `source branch ${source} is protected; it is never pushed, open the MR/PR from a work branch`,
    );
  }
  const entry = (await listGitWorktrees(defaultGitRun, root)).find(
    (item) => item.branch === source,
  );
  if (entry === undefined) {
    throw new RefusalError(
      `branch ${source} is not checked out in a registered worktree (git worktree list)`,
    );
  }
  const selectors: MergeRequestSelector[] =
    selection.kind === "topic"
      ? [{ kind: "topic", intent: selection.intent }]
      : [...new Set([MAIN_BRANCH, config.target_branch])].map((target) =>
          selection.kind === "release"
            ? { kind: "release", version: selection.version, target }
            : { kind: "hotfix", name: selection.name, target },
        );
  const requests: PublishMergeRequest[] = [];
  const tags = new Set<string>();
  for (const selector of selectors) {
    const file = join(entry.path, mergeRequestPath(selector));
    if (!(await exists(file))) {
      throw new RefusalError(
        `MR/PR file ${file} does not exist; run ${hintOf(selection)}`,
      );
    }
    const prepared = await readMergeRequestFile(file);
    if (prepared.source !== source) {
      throw new RefusalError(
        `MR/PR file ${file} names source ${prepared.source}, not ${source}; run ${hintOf(selection)}`,
      );
    }
    if (selector.kind !== "topic" && prepared.target !== selector.target) {
      throw new RefusalError(
        `MR/PR file ${file} names target ${prepared.target}, not ${selector.target}; run ${hintOf(selection)}`,
      );
    }
    await assertRefName(prepared.target, "target branch");
    if (prepared.target === source) {
      throw new RefusalError(
        `MR/PR file ${file} has the source branch ${source} as its target`,
      );
    }
    if (selector.kind !== "topic") {
      tags.add(prepared.tag ?? "");
    }
    requests.push({
      target: prepared.target,
      title: prepared.title,
      body: prepared.body,
      file,
    });
  }
  let tag: string | undefined;
  if (selection.kind !== "topic") {
    tag =
      selection.kind === "release" ? versionTag(selection.version) : undefined;
    const recorded = [...tags];
    const named = tag ?? recorded[0] ?? "";
    if (
      recorded.length !== 1 ||
      !named.startsWith("v") ||
      parseSemver(named.slice(1)) === undefined ||
      (tag !== undefined && named !== tag)
    ) {
      throw new RefusalError(
        `the MR/PR files of ${source} must carry the tag ${tag ?? "v<version>"}; run ${hintOf(selection)}`,
      );
    }
    tag = named;
    if (!(await refExists(root, `refs/tags/${tag}`))) {
      throw new RefusalError(
        `tag ${tag} does not exist; run ${hintOf(selection)}`,
      );
    }
    const contained = await defaultGitRun(
      [
        "merge-base",
        "--is-ancestor",
        `refs/tags/${tag}^{commit}`,
        `refs/heads/${source}`,
      ],
      { cwd: root },
    );
    if (contained.status !== 0) {
      throw new RefusalError(
        `tag ${tag} is not an ancestor of the tip of ${source}; the tag does not belong to the branch, nothing is pushed`,
      );
    }
  }
  return { source, tag, worktree: entry.path, requests };
}

interface StepRun {
  readonly steps: readonly PublishStep[];
  readonly worktree: string;
  readonly root: string;
  readonly remote: string;
  readonly prTool: string;
  readonly source: string;
  readonly tag: string | undefined;
  readonly run: PrRunner;
  readonly context: CommandContext;
}

// EN: Object id of a local ref, or `undefined` when it does not exist.
// RU: Идентификатор объекта локальной ссылки либо `undefined`, если ее нет.
async function localRef(
  root: string,
  ref: string,
): Promise<string | undefined> {
  const result = await defaultGitRun(
    ["rev-parse", "--verify", "--quiet", ref],
    { cwd: root },
  );
  const oid = result.stdout.trim();
  return result.status === 0 && oid !== "" ? oid : undefined;
}

// EN: The first line of `text` that is an http(s) URL, as `pr_tool create` prints the URL of the new MR/PR.
// RU: Первая строка `text`, являющаяся URL http(s), так как `pr_tool create` печатает URL нового MR/PR.
function urlIn(text: string): string | undefined {
  return text
    .split("\n")
    .map((line) => line.trim())
    .find((line) => /^https?:\/\/\S+$/.test(line));
}

// EN: Runs the steps in order and makes a re-run safe: a push whose ref the remote already holds at the same object is
// EN: skipped, and when the source branch was on the remote before this run an MR/PR that is already open from the
// EN: source to its target is not created again. Nothing is forced; a push that git rejects (non-fast-forward) fails.
// EN: The first failure stops the run with the report lines of `DeliveryStepError` (exit 1); when the source branch was
// EN: on the remote, the report names the MR/PR that is open from the source to a target, read once before the stop.
// RU: Выполняет шаги по порядку и делает повторный запуск безопасным: push ссылки, которую remote уже содержит на том же
// RU: объекте, пропускается, а если ветка-источник была на remote до этого запуска, уже открытый MR/PR из источника в его
// RU: цель не создается повторно. Ничего не отправляется принудительно; push, отклоненный git (не fast-forward),
// RU: падает. Первый сбой останавливает запуск со строками отчета `DeliveryStepError` (код 1); если ветка-источник была
// RU: на remote, отчет называет MR/PR, открытый из источника в цель, прочитанный один раз перед остановкой.
async function runSteps(options: StepRun): Promise<void> {
  const { steps, worktree, context } = options;
  const done: string[] = [];
  let url: string | undefined;
  let remoteBranchExisted = false;
  // EN: Targets whose open MR/PR list was already read in this run; each list call is made at most once.
  // RU: Цели, чей список открытых MR/PR уже прочитан в этом запуске; каждый вызов списка выполняется не более одного раза.
  const listed = new Set<string>();
  // EN: Read-only lookup of an open MR/PR from the source to a target not listed yet, for the report of a stopped run.
  // EN: A failed lookup leaves the MR/PR unknown so that the report keeps the original failure.
  // RU: Только читающий поиск открытого MR/PR из источника в еще не прочитанную цель для отчета остановленного запуска.
  // RU: Неудачный поиск оставляет MR/PR неизвестным, чтобы отчет сохранил исходный сбой.
  const lookupOpen = async (): Promise<void> => {
    if (url !== undefined || !remoteBranchExisted) {
      return;
    }
    for (const step of steps) {
      if (
        step.kind !== "merge-request" ||
        step.target === undefined ||
        listed.has(step.target)
      ) {
        continue;
      }
      listed.add(step.target);
      try {
        const open = await listOpenMergeRequests(
          options.run,
          options.prTool,
          options.source,
          step.target,
          worktree,
        );
        const existing = open[0];
        if (existing !== undefined) {
          url = existing.url;
          return;
        }
      } catch {
        return;
      }
    }
  };
  const failure = async (
    index: number,
    failed: string,
    error: string,
  ): Promise<DeliveryStepError> => {
    await lookupOpen();
    return new DeliveryStepError("publish", {
      finished: done,
      failed,
      error,
      ...(url === undefined ? {} : { url }),
      remaining: steps.slice(index).map((item) => formatCommand(item.argv)),
    });
  };
  const branchRef = `refs/heads/${options.source}`;
  const tagRef =
    options.tag === undefined ? undefined : `refs/tags/${options.tag}`;
  let remote: Map<string, string>;
  try {
    remote = await remoteRefs(worktree, options.remote, [
      branchRef,
      ...(tagRef === undefined ? [] : [tagRef]),
    ]);
  } catch (error) {
    if (error instanceof ToolReadError) {
      throw await failure(0, formatCommand(error.argv), error.detail);
    }
    throw error;
  }
  remoteBranchExisted = remote.has(branchRef);
  for (const [index, step] of steps.entries()) {
    const line = formatCommand(step.argv);
    if (step.kind === "push-branch" || step.kind === "push-tag") {
      const ref = step.kind === "push-branch" ? branchRef : tagRef;
      const held = ref === undefined ? undefined : remote.get(ref);
      if (
        ref !== undefined &&
        held !== undefined &&
        held === (await localRef(options.root, ref))
      ) {
        done.push(
          `${line} (skipped: ${options.remote} holds ${ref} at ${held})`,
        );
        continue;
      }
    }
    if (
      step.kind === "merge-request" &&
      step.target !== undefined &&
      remoteBranchExisted
    ) {
      listed.add(step.target);
      const open = await listOpenMergeRequests(
        options.run,
        options.prTool,
        options.source,
        step.target,
        worktree,
      ).catch(async (error: unknown) => {
        if (error instanceof ToolReadError) {
          throw await failure(index, formatCommand(error.argv), error.detail);
        }
        throw error;
      });
      const existing = open[0];
      if (existing !== undefined) {
        url = existing.url;
        context.logger.info(`MR/PR to ${step.target} is open: ${existing.url}`);
        done.push(`${line} (skipped: MR/PR ${existing.url} is open)`);
        continue;
      }
    }
    const call = await runCall(
      step.kind === "merge-request" ? options.run : defaultPrRunner,
      step.argv,
      worktree,
    );
    if ("error" in call) {
      throw await failure(index, line, call.error);
    }
    if (call.result.status !== 0) {
      throw await failure(index, line, processError(call.result));
    }
    const stdout = call.result.stdout.trim();
    if (step.kind === "merge-request") {
      url = urlIn(stdout) ?? url;
    }
    if (stdout !== "") {
      context.logger.info(stdout);
    }
    done.push(line);
  }
}

async function runPublish(
  context: CommandContext,
  deps: GitCliDeps,
): Promise<CommandOutcome> {
  const confirm = context.getFlag("confirm");
  return refusing(context, async () => {
    // EN: The worker-role refusal is the first step, before any argument, repository or remote is read.
    // RU: Отказ по роли рабочего - первый шаг, до чтения любого аргумента, репозитория или remote.
    if (confirm) {
      assertNotWorkerRole("aidlc-git publish --confirm", context.env);
    }
    const selection = selectionOf(context);
    if (selection.kind === "release") {
      assertSemver(selection.version);
    }
    const environment = await openEnvironment(context, deps);
    const { config } = environment;
    assertPrTool(config.pr_tool);
    const prepared = await prepare(environment, selection);
    const steps = buildPublishPlan({
      remote: config.remote,
      prTool: config.pr_tool,
      source: prepared.source,
      ...(prepared.tag === undefined ? {} : { tag: prepared.tag }),
      mergeRequests: prepared.requests,
    });
    const oversized = findOversizedStep(steps);
    if (oversized !== undefined) {
      throw new RefusalError(
        `the MR/PR to ${oversized.step.target ?? "the target"} has an argument of ${String(oversized.bytes)} bytes; the limit is ${String(MAX_ARGV_ELEMENT_BYTES - 1)} bytes, nothing is pushed`,
      );
    }
    if (confirm) {
      await runSteps({
        steps,
        worktree: prepared.worktree,
        root: environment.root,
        remote: config.remote,
        prTool: config.pr_tool,
        source: prepared.source,
        tag: prepared.tag,
        run: deps.prRunner ?? defaultPrRunner,
        context,
      });
    }
    const commands = steps.map((step) => [...step.argv]);
    return {
      result: {
        result: {
          confirmed: confirm,
          pushed: confirm,
          commands,
          source: prepared.source,
          ...(prepared.tag === undefined ? {} : { tag: prepared.tag }),
          merge_requests: prepared.requests.map(({ target, title, file }) => ({
            target,
            title,
            file,
          })),
        },
      },
      text: commands.map((argv) => formatCommand(argv)).join("\n"),
    };
  });
}

export function createPublishCommand(deps: GitCliDeps): CommandSpec {
  return {
    name: "publish",
    summary: "Push a branch and open its MR/PR (dry run without --confirm)",
    options: {
      intent: {
        type: "string",
        description: "Intent id (topic branch)",
        valueName: "intent-id",
      },
      release: {
        type: "string",
        description: "Release version",
        valueName: "version",
      },
      hotfix: {
        type: "string",
        description: "Hotfix name",
        valueName: "name",
      },
      confirm: {
        type: "boolean",
        description: "Run the push and the pr_tool commands",
      },
    },
    run: (context) => runPublish(context, deps),
  };
}
