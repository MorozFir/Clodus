import { UsageError } from "../../shared/errors.js";
import type { CommandContext, CommandSpec } from "../../shared/cli.js";
import { commitCoordinatorEvents } from "../../run/questions/commit-events.js";
import { RefusalError } from "../errors.js";
import { assertIdentifier } from "../ids/ids.js";
import {
  openEnvironment,
  readIntentGit,
  type GitCliDeps,
} from "./start-context.js";
import { currentBranch, runTopicFile, TEXT_OPTIONS } from "./topic-file.js";

// EN: Command `intent finish`: the completion gate of an intent and the MR/PR file of the topic branch.
// RU: Команда `intent finish`: проверка завершенности интента и файл MR/PR ветки topic.

// EN: Commits the uncommitted lines of `events.jsonl` of the intent when the current branch is its topic branch, so the
// EN: events are part of the topic branch before the finish checks run. On another branch, or when the intent cannot be
// EN: read, nothing is committed and `runTopicFile` reports the refusal as before.
// RU: Коммитит незакоммиченные строки `events.jsonl` интента, если текущая ветка - его ветка topic, поэтому события
// RU: попадают в ветку topic до проверок завершения. В другой ветке или при нечитаемом интенте ничего не коммитится, а
// RU: отказ сообщает `runTopicFile`, как и прежде.
async function commitPendingEvents(
  context: CommandContext,
  deps: GitCliDeps,
  intentId: string | undefined,
): Promise<void> {
  if (intentId === undefined) {
    return;
  }
  try {
    const intent = assertIdentifier(intentId, "intent id");
    const environment = await openEnvironment(context, deps);
    const { topic } = await readIntentGit(environment, intent);
    if ((await currentBranch(environment.root)) === topic) {
      await commitCoordinatorEvents(environment.root, intent);
    }
  } catch (error) {
    if (!(error instanceof RefusalError || error instanceof UsageError)) {
      throw error;
    }
  }
}

export function createFinishCommand(deps: GitCliDeps): CommandSpec {
  return {
    name: "intent",
    summary: "Intent level commands",
    subcommands: [
      {
        name: "finish",
        summary:
          "Check that an intent is complete and write the MR/PR file of the topic branch",
        positionals: [{ name: "intent-id", description: "Intent id" }],
        options: {
          ...TEXT_OPTIONS,
          "no-fetch": {
            type: "boolean",
            description: "Skip git fetch --prune before the checks",
          },
        },
        run: async (context) => {
          await commitPendingEvents(context, deps, context.positionals[0]);
          return runTopicFile(context, deps, context.positionals[0], "finish");
        },
      },
    ],
  };
}
