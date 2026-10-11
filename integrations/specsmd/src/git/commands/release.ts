import type { CommandSpec } from "../../shared/cli.js";
import { finishFlow, startFlow } from "./flow.js";
import type { GitCliDeps } from "./start-context.js";

// EN: Commands `release start` and `release finish`.
// RU: Команды `release start` и `release finish`.

export function createReleaseCommand(deps: GitCliDeps): CommandSpec {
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
        run: (context) => startFlow(context, deps, "release"),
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
        run: (context) => finishFlow(context, deps, "release"),
      },
    ],
  };
}
