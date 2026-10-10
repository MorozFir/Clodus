// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.
import type { CommandSpec } from "../../shared/cli.js";
/* eslint-disable @typescript-eslint/no-unused-vars */
import type { GitCliDeps } from "./start-context.js";

// EN: Commands `topic start`, `stage start` and `bolt start`.
// RU: Команды `topic start`, `stage start` и `bolt start`.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

// EN: Registered with their options so that the command line parses; the bodies raise the sentinel until implemented.
// RU: Зарегистрированы с опциями, чтобы командная строка разбиралась; тела вызывают sentinel до реализации.
export function createStartCommands(_deps: GitCliDeps): readonly CommandSpec[] {
  const run = (): never => {
    throw new NotImplementedError();
  };
  return [
    {
      name: "topic",
      summary:
        "Create the topic branch, its worktree and the inception branch and worktree",
      subcommands: [
        {
          name: "start",
          summary: "Start the topic branch of an intent",
          options: {
            type: {
              type: "string",
              description: "Topic type",
            },
            name: {
              type: "string",
              description: "Kebab-case name of the topic",
              valueName: "name",
            },
            intent: {
              type: "string",
              description: "Intent id",
              valueName: "intent-id",
            },
          },
          run,
        },
      ],
    },
    {
      name: "stage",
      summary: "Create the branch and worktree of a stage",
      subcommands: [
        {
          name: "start",
          summary: "Start the inception or operations stage of an intent",
          options: {
            intent: {
              type: "string",
              description: "Intent id",
              valueName: "intent-id",
            },
            stage: {
              type: "string",
              description: "Stage",
            },
          },
          run,
        },
      ],
    },
    {
      name: "bolt",
      summary: "Create the branch and worktree of a bolt",
      subcommands: [
        {
          name: "start",
          summary: "Start a planned bolt from the topic tip",
          positionals: [{ name: "bolt-id", description: "Bolt id" }],
          run,
        },
      ],
    },
  ];
}
