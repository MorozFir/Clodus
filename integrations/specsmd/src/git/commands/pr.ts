import { setTimeout as delay } from "node:timers/promises";
import type {
  CommandContext,
  CommandOutcome,
  CommandSpec,
} from "../../shared/cli.js";
import { GIT_EXIT } from "../../shared/exit-codes.js";
import { RefusalError } from "../errors.js";
import {
  assertNotWorkerRole,
  defaultPrRunner,
} from "../finish/delivery-report.js";
import { mergePullRequest, type Precondition } from "../finish/pr-merge.js";
import { assertPrTool, formatCommand } from "../finish/publish-plan.js";
import { assertIdentifier } from "../ids/ids.js";
import { assertRefName } from "../worktree/refs.js";
import { refusing } from "./common.js";
import {
  openEnvironment,
  readIntentGit,
  type GitCliDeps,
} from "./start-context.js";
import { intentTarget, runTopicFile, TEXT_OPTIONS } from "./topic-file.js";

// EN: Commands `pr prepare` (title and body of the MR/PR of the topic branch, written under the intent directory) and
// EN: `pr merge` (merge of the open MR/PR of the topic branch after its preconditions).
// RU: Команды `pr prepare` (заголовок и тело MR/PR ветки topic, записанные в каталог интента) и `pr merge` (слияние
// RU: открытого MR/PR ветки topic после проверки его предусловий).

const STATE_TEXT = {
  ok: "[ok]",
  failed: "[failed]",
  skipped: "[not checked]",
} as const;

function stateOf(item: Precondition): keyof typeof STATE_TEXT {
  return item.ok === undefined ? "skipped" : item.ok ? "ok" : "failed";
}

async function runMerge(
  context: CommandContext,
  deps: GitCliDeps,
): Promise<CommandOutcome> {
  const given = context.requireString("intent");
  const confirm = context.getFlag("confirm");
  return refusing(context, async () => {
    if (confirm) {
      assertNotWorkerRole("aidlc-git pr merge --confirm", context.env);
    }
    const intent = assertIdentifier(given, "intent id");
    const environment = await openEnvironment(context, deps);
    const { config, root } = environment;
    assertPrTool(config.pr_tool);
    const { block, topic } = await readIntentGit(environment, intent);
    await assertRefName(topic, "topic_branch of the intent");
    const target = await intentTarget(block, config.target_branch);
    if (target === topic) {
      throw new RefusalError(
        `intent ${intent}: the target branch ${target} is its topic branch ${topic}; nothing to merge`,
      );
    }
    const outcome = await mergePullRequest({
      intent,
      root,
      prTool: config.pr_tool,
      remote: config.remote,
      topic,
      target,
      requireCi: config.merge_request.require_ci,
      ciWaitMs: config.merge_request.ci_wait_ms,
      confirm,
      run: deps.prRunner ?? defaultPrRunner,
      sleep: deps.sleep ?? ((ms: number) => delay(ms)),
      now: environment.now,
    });
    const preconditions = outcome.preconditions.map((item) => ({
      name: item.name,
      state: stateOf(item),
      detail: item.detail,
    }));
    if (outcome.merged) {
      return {
        result: {
          result: {
            confirmed: true,
            merged: true,
            number: outcome.number,
            url: outcome.url,
            head: outcome.head,
            merge_commit: outcome.mergeCommit ?? null,
            preconditions,
          },
        },
        text: [
          `merged MR/PR #${String(outcome.number)} ${outcome.url ?? ""}`,
          `merge commit: ${outcome.mergeCommit ?? "unknown (pr_tool did not report it)"}`,
        ].join("\n"),
      };
    }
    const failed = outcome.preconditions.filter((item) => item.ok === false);
    const text = [
      ...outcome.preconditions.map(
        (item) => `${STATE_TEXT[stateOf(item)]} ${item.name}: ${item.detail}`,
      ),
      `merge command: ${formatCommand(outcome.command)}`,
    ].join("\n");
    for (const item of failed) {
      context.logger.error(`precondition ${item.name} failed: ${item.detail}`);
    }
    return {
      ...(failed.length === 0 ? {} : { exitCode: GIT_EXIT.REFUSED }),
      result: {
        result: {
          confirmed: false,
          merged: false,
          preconditions,
          command: [...outcome.command],
        },
        ...(failed.length === 0
          ? {}
          : {
              problems: failed.map((item) => `${item.name}: ${item.detail}`),
            }),
      },
      text,
    };
  });
}

export function createPrCommand(deps: GitCliDeps): CommandSpec {
  return {
    name: "pr",
    summary: "MR/PR commands",
    subcommands: [
      {
        name: "prepare",
        summary: "Write the title and body of the MR/PR of the topic branch",
        options: {
          intent: {
            type: "string",
            description: "Intent id",
            valueName: "intent-id",
          },
          ...TEXT_OPTIONS,
          "no-fetch": {
            type: "boolean",
            description: "Skip git fetch --prune before the checks",
          },
        },
        run: (context) =>
          runTopicFile(context, deps, context.getString("intent"), "prepare"),
      },
      {
        name: "merge",
        summary:
          "Merge the open MR/PR of the topic branch after its preconditions (dry run without --confirm)",
        options: {
          intent: {
            type: "string",
            description: "Intent id",
            required: true,
            valueName: "intent-id",
          },
          confirm: {
            type: "boolean",
            description: "Run the merge call of pr_tool",
          },
        },
        run: (context) => runMerge(context, deps),
      },
    ],
  };
}
