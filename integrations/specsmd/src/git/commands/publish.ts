import { stat } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import type {
  CommandContext,
  CommandOutcome,
  CommandSpec,
} from "../../shared/cli.js";
import { AidlcError, UsageError, formatError } from "../../shared/errors.js";
import { exec } from "../../shared/exec.js";
import { RefusalError } from "../errors.js";
import {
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

/**
 * EN: A step of `publish --confirm` failed; exit code 1. The message names the step and the steps already done.
 * RU: Шаг `publish --confirm` не удался; код завершения 1. Сообщение называет шаг и уже выполненные шаги.
 */
export class PublishStepError extends AidlcError {
  constructor(message: string, options: { cause?: unknown } = {}) {
    super("publish-step", message, options);
  }
}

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

// EN: Runs the steps in order; the first failure stops the run with the failing and the finished commands named.
// RU: Выполняет шаги по порядку; первый сбой останавливает запуск с названием упавшей и выполненных команд.
async function runSteps(
  steps: readonly PublishStep[],
  worktree: string,
  context: CommandContext,
): Promise<void> {
  const done: string[] = [];
  for (const [index, step] of steps.entries()) {
    const line = formatCommand(step.argv);
    const finished = done.length === 0 ? "none" : done.join("; ");
    let reason: string | undefined;
    try {
      const result = await exec(step.argv, {
        cwd: worktree,
        env: { GIT_TERMINAL_PROMPT: "0" },
      });
      if (result.status !== 0) {
        const detail = result.stderr.trim().split("\n").at(-1)?.trim() ?? "";
        reason = `exit ${String(result.status ?? result.signal)}${detail === "" ? "" : `: ${detail}`}`;
      } else if (result.stdout.trim() !== "") {
        context.logger.info(result.stdout.trim());
      }
    } catch (error) {
      reason = formatError(error);
    }
    if (reason !== undefined) {
      const remaining = steps
        .slice(index)
        .map((item) => formatCommand(item.argv))
        .join("; ");
      throw new PublishStepError(
        `publish stopped at \`${line}\` (${reason}); done before it: ${finished}; commands that remain to run: ${remaining}`,
      );
    }
    done.push(line);
  }
}

// EN: `pr_tool` is a bare command name or an absolute path; a relative path with a separator would run a program of
// EN: the work tree and is refused (exit 3).
// RU: `pr_tool` - простое имя команды или абсолютный путь; относительный путь с разделителем запустил бы программу
// RU: рабочего дерева и отклоняется (код 3).
function assertPrTool(tool: string): void {
  if (tool.includes("/") && !isAbsolute(tool)) {
    throw new RefusalError(
      `pr_tool "${tool}" must be a bare command name or an absolute path`,
    );
  }
}

async function runPublish(
  context: CommandContext,
  deps: GitCliDeps,
): Promise<CommandOutcome> {
  const selection = selectionOf(context);
  const confirm = context.getFlag("confirm");
  return refusing(context, async () => {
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
      await runSteps(steps, prepared.worktree, context);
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
