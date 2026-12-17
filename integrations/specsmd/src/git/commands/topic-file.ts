import { join } from "node:path";
import type { CommandContext, CommandOutcome } from "../../shared/cli.js";
import { GIT_EXIT } from "../../shared/exit-codes.js";
import { UsageError } from "../../shared/errors.js";
import { IncompleteError, RefusalError } from "../errors.js";
import { fetchRemote } from "../fetch.js";
import { runFinishChecks } from "../finish/checks.js";
import {
  assertGeneratedMergeRequest,
  composeMergeRequest,
  mergeRequestPath,
  writeMergeRequestFile,
} from "../finish/pull-request-file.js";
import { assertIdentifier } from "../ids/ids.js";
import { branchChanges } from "../messages/diff.js";
import type { GitBlock } from "../state/git-state.js";
import { defaultGitRun } from "../worktree/git-run.js";
import { assertRefName } from "../worktree/refs.js";
import { refusing } from "./common.js";
import {
  openEnvironment,
  readIntentGit,
  refExists,
  type GitCliDeps,
} from "./start-context.js";

// EN: Shared part of `intent finish` and `pr prepare`: the checks of the repository and the branch, the diff against the
// EN: target branch of the intent and the MR/PR file of the topic branch.
// RU: Общая часть `intent finish` и `pr prepare`: проверки репозитория и ветки, diff относительно целевой ветки интента
// RU: и файл MR/PR ветки topic.

/**
 * EN: Options of the MR/PR text shared by the commands that write an MR/PR file.
 * RU: Опции текста MR/PR, общие для команд, записывающих файл MR/PR.
 */
export const TEXT_OPTIONS = {
  summary: {
    type: "string",
    description: "Summary paragraph of the MR/PR",
    valueName: "text",
  },
  breaking: {
    type: "string",
    multiple: true,
    description: "Breaking change for the MR/PR",
    valueName: "text",
  },
  verification: {
    type: "string",
    multiple: true,
    description: "Verification step for the MR/PR",
    valueName: "text",
  },
} as const;

export interface MergeRequestText {
  readonly summary?: string;
  readonly breaking: readonly string[];
  readonly verification: readonly string[];
}

/**
 * EN: The text options of the command as the input of `composeMergeRequest`.
 * RU: Текстовые опции команды как вход `composeMergeRequest`.
 */
export function textOptions(context: CommandContext): MergeRequestText {
  const summary = context.getString("summary");
  return {
    ...(summary === undefined ? {} : { summary }),
    breaking: context.getStrings("breaking"),
    verification: context.getStrings("verification"),
  };
}

// EN: The branch checked out in `root`; a detached `HEAD` is refused (exit 3).
// RU: Ветка, выбранная в `root`; отсоединенный `HEAD` отклоняется (код 3).
export async function currentBranch(root: string): Promise<string> {
  const result = await defaultGitRun(["symbolic-ref", "--quiet", "HEAD"], {
    cwd: root,
  });
  const ref = result.stdout.trim();
  if (result.status !== 0 || !ref.startsWith("refs/heads/")) {
    throw new RefusalError(
      `HEAD of ${root} is detached; check out the topic branch`,
    );
  }
  return ref.slice("refs/heads/".length);
}

/**
 * EN: Target branch of an intent: `target_branch` of its block, otherwise the project `target_branch`. A recorded name
 * EN: that git refuses is refused (exit 3).
 * RU: Целевая ветка интента: `target_branch` его блока, иначе `target_branch` проекта. Записанное имя, которое
 * RU: отвергает git, отклоняется (код 3).
 */
export async function intentTarget(
  block: GitBlock,
  fallback: string,
): Promise<string> {
  const value = block["target_branch"];
  return value === undefined || value === null || value === ""
    ? fallback
    : assertRefName(value, "target_branch of the intent");
}

export type TopicFileMode = "finish" | "prepare";

/**
 * EN: Runs `intent finish` (completion checks) or `pr prepare` (no completion checks) for the intent.
 * RU: Выполняет `intent finish` (с проверками завершенности) или `pr prepare` (без них) для интента.
 */
export async function runTopicFile(
  context: CommandContext,
  deps: GitCliDeps,
  intentId: string | undefined,
  mode: TopicFileMode,
): Promise<CommandOutcome> {
  if (intentId === undefined) {
    throw new UsageError(
      mode === "finish"
        ? "missing argument <intent-id>"
        : "missing required option --intent",
    );
  }
  const intent = assertIdentifier(intentId, "intent id");
  const text = textOptions(context);
  return refusing(context, async () => {
    const environment = await openEnvironment(context, deps);
    const { root, config } = environment;
    const { block, topic } = await readIntentGit(environment, intent);
    const current = await currentBranch(root);
    if (current !== topic) {
      throw new RefusalError(
        `the current branch ${current} is not the topic branch ${topic} of intent ${intent}; run the command in the topic worktree`,
      );
    }
    if (!context.getFlag("no-fetch")) {
      const failure = await fetchRemote(root, config.remote);
      if (failure !== undefined) {
        throw new IncompleteError(
          `git fetch --prune ${config.remote} failed (${failure}); nothing written`,
        );
      }
    }
    const base = await intentTarget(block, config.target_branch);
    const range = `${config.remote}/${base}`;
    if (!(await refExists(root, `refs/remotes/${range}`))) {
      throw new RefusalError(`target branch ${range} does not exist`);
    }
    let warnings: readonly string[] = [];
    if (mode === "finish") {
      const report = await runFinishChecks({
        root,
        config,
        intent,
        base,
        topic,
      });
      warnings = report.warnings;
      if (report.failures.length > 0) {
        const problems = report.failures.map((failure) => failure.message);
        for (const problem of problems) {
          context.logger.error(problem);
        }
        return {
          exitCode: GIT_EXIT.REFUSED,
          result: { problems, failures: report.failures },
        };
      }
    }
    const changes = await branchChanges(defaultGitRun, root, range, "HEAD");
    const { title, body, files } = composeMergeRequest({
      scope: intent,
      source: topic,
      target: base,
      ...text,
      changes,
      limits: {
        bodyMaxLength: config.merge_request.body_max_length,
        moduleFilesThreshold: config.merge_request.module_files_threshold,
      },
    });
    assertGeneratedMergeRequest(`${title}\n\n${body}`, config);
    const file = join(root, mergeRequestPath({ kind: "topic", intent }));
    await writeMergeRequestFile(file, {
      source: topic,
      target: base,
      title,
      body,
      ...(files === undefined ? {} : { files }),
    });
    const result = {
      intent,
      topic,
      base,
      file,
      title,
      warnings: [...warnings],
    };
    for (const warning of warnings) {
      context.logger.warn(warning);
    }
    // EN: The `body` of `pr prepare` is the file text after the closing frontmatter delimiter, blank line included.
    // RU: Поле `body` команды `pr prepare` - текст файла после закрывающего разделителя frontmatter, включая пустую строку.
    return {
      result: {
        result: mode === "finish" ? result : { ...result, body: `\n${body}` },
      },
      text: `${file}\n${title}`,
    };
  });
}
