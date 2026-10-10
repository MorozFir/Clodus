// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.
import type { CommandSpec } from "../../shared/cli.js";

// EN: Command `commit`: commits the artifacts of a stage on the recorded work branch.
// RU: Команда `commit`: коммитит артефакты стадии в записанной рабочей ветке.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

export function createCommitCommand(): CommandSpec {
  return {
    name: "commit",
    summary:
      "Commit the artifacts of a stage with a message from the templates",
    options: {
      intent: {
        type: "string",
        description: "Intent id",
        valueName: "intent-id",
      },
      stage: {
        type: "string",
        description:
          "Stage: inception, operations, complete or a stage slug of a bolt",
        valueName: "stage",
      },
      bolt: {
        type: "string",
        description: "Bolt id (construction stages)",
        valueName: "bolt-id",
      },
      summary: {
        type: "string",
        description: "Summary paragraph of the message",
        valueName: "text",
      },
    },
    run: (): never => {
      throw new NotImplementedError();
    },
  };
}
