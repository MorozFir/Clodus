/* eslint-disable @typescript-eslint/no-unused-vars */
// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.
import type { CommandSpec } from "../../shared/cli.js";
import type { GitCliDeps } from "./start-context.js";

// EN: Commands `release start` and `release finish`.
// RU: Команды `release start` и `release finish`.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

export function createReleaseCommand(_deps: GitCliDeps): CommandSpec {
  return {
    name: "release",
    summary: "Release flow",
    subcommands: [
      {
        name: "start",
        summary:
          "Create release/<version> from the base branch with its worktree",
        options: {
          version: {
            type: "string",
            description: "SemVer MAJOR.MINOR.PATCH",
            valueName: "semver",
          },
        },
        run: () => {
          throw new NotImplementedError();
        },
      },
      {
        name: "finish",
        summary:
          "Tag the release and write the MR/PR files to main and the base branch",
        options: {
          version: {
            type: "string",
            description: "SemVer MAJOR.MINOR.PATCH",
            valueName: "semver",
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
