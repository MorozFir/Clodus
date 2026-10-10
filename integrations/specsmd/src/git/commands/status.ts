// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.
import type { CommandSpec } from "../../shared/cli.js";

// EN: Command `status`: where the work of an intent lives and what is merged.
// RU: Команда `status`: где находится работа интента и что слито.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

export function createStatusCommand(): CommandSpec {
  return {
    name: "status",
    summary: "Report the branches, worktrees and merge state of intents",
    options: {
      intent: {
        type: "string",
        description: "Intent id; every intent of the current tree when absent",
        valueName: "intent-id",
      },
    },
    run: (): never => {
      throw new NotImplementedError();
    },
  };
}
