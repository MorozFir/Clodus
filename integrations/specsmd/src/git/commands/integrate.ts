/* eslint-disable @typescript-eslint/no-unused-vars */
// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.
import type { CommandSpec } from "../../shared/cli.js";
import type { GitCliDeps } from "./start-context.js";

// EN: Command `integrate`: merges a work branch into the topic branch and removes it.
// RU: Команда `integrate`: сливает рабочую ветку в ветку topic и удаляет ее.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

export function createIntegrateCommand(_deps: GitCliDeps): CommandSpec {
  return {
    name: "integrate",
    summary: "Merge a work branch into the topic branch with --no-ff",
    options: {
      intent: {
        type: "string",
        description: "Intent id",
        valueName: "intent-id",
      },
      stage: {
        type: "string",
        description: "Stage to integrate",
        valueName: "inception|operations",
      },
      bolt: {
        type: "string",
        description: "Bolt to integrate",
        valueName: "bolt-id",
      },
      summary: {
        type: "string",
        description: "Summary paragraph of the message",
        valueName: "text",
      },
      breaking: {
        type: "string",
        multiple: true,
        description: "Breaking change for the MR/PR (bolt_integration: pr)",
        valueName: "text",
      },
      verification: {
        type: "string",
        multiple: true,
        description: "Verification step for the MR/PR (bolt_integration: pr)",
        valueName: "text",
      },
    },
    run: (): never => {
      throw new NotImplementedError();
    },
  };
}
