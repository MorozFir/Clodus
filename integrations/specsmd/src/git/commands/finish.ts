/* eslint-disable @typescript-eslint/no-unused-vars */
// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.
import type { CommandSpec } from "../../shared/cli.js";
import type { GitCliDeps } from "./start-context.js";

// EN: Command `intent finish`: the completion gate of an intent and the MR/PR file of the topic branch.
// RU: Команда `intent finish`: проверка завершенности интента и файл MR/PR ветки topic.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

export function createFinishCommand(_deps: GitCliDeps): CommandSpec {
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
          "no-fetch": {
            type: "boolean",
            description: "Skip git fetch --prune before the checks",
          },
        },
        run: () => {
          throw new NotImplementedError();
        },
      },
    ],
  };
}
