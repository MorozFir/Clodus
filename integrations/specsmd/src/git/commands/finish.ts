import type { CommandSpec } from "../../shared/cli.js";
import { runTopicFile, TEXT_OPTIONS } from "./topic-file.js";
import type { GitCliDeps } from "./start-context.js";

// EN: Command `intent finish`: the completion gate of an intent and the MR/PR file of the topic branch.
// RU: Команда `intent finish`: проверка завершенности интента и файл MR/PR ветки topic.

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
        run: (context) =>
          runTopicFile(context, deps, context.positionals[0], "finish"),
      },
    ],
  };
}
