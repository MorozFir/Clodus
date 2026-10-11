import type { CommandSpec } from "../../shared/cli.js";
import { runTopicFile, TEXT_OPTIONS } from "./topic-file.js";
import type { GitCliDeps } from "./start-context.js";

// EN: Command `pr prepare`: title and body of the MR/PR of the topic branch, written under the intent directory.
// RU: Команда `pr prepare`: заголовок и тело MR/PR ветки topic, записанные в каталог интента.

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
    ],
  };
}
