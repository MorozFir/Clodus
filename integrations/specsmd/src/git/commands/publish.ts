/* eslint-disable @typescript-eslint/no-unused-vars */
// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.
import type { CommandSpec } from "../../shared/cli.js";
import type { GitCliDeps } from "./start-context.js";

// EN: Command `publish`: pushes the branch (and the tag) and opens the MR/PR from the prepared files.
// RU: Команда `publish`: отправляет ветку (и тег) и открывает MR/PR по подготовленным файлам.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

export function createPublishCommand(_deps: GitCliDeps): CommandSpec {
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
    run: () => {
      throw new NotImplementedError();
    },
  };
}
