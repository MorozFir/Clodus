/* eslint-disable @typescript-eslint/no-unused-vars */
// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.
import type { CommandSpec } from "../../shared/cli.js";
import type { GitCliDeps } from "./start-context.js";

// EN: Command `pr prepare`: title and body of the MR/PR of the topic branch, written under the intent directory.
// RU: Команда `pr prepare`: заголовок и тело MR/PR ветки topic, записанные в каталог интента.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

export function createPrCommand(_deps: GitCliDeps): CommandSpec {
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
