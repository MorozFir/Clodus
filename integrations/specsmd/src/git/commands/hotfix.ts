/* eslint-disable @typescript-eslint/no-unused-vars */
// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.
import type { CommandSpec } from "../../shared/cli.js";
import type { GitCliDeps } from "./start-context.js";

// EN: Commands `hotfix start` and `hotfix finish`.
// RU: Команды `hotfix start` и `hotfix finish`.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

export function createHotfixCommand(_deps: GitCliDeps): CommandSpec {
  return {
    name: "hotfix",
    summary: "Hotfix flow",
    subcommands: [
      {
        name: "start",
        summary: "Create hotfix/<name> from main with its worktree",
        options: {
          name: {
            type: "string",
            description: "Kebab-case name of the hotfix",
            valueName: "slug",
          },
        },
        run: () => {
          throw new NotImplementedError();
        },
      },
      {
        name: "finish",
        summary:
          "Tag the hotfix and write the MR/PR files to main and the base branch",
        options: {
          version: {
            type: "string",
            description: "SemVer MAJOR.MINOR.PATCH",
            valueName: "semver",
          },
          name: {
            type: "string",
            description: "Kebab-case name of the hotfix",
            valueName: "slug",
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
