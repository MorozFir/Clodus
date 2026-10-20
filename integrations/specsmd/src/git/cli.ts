import type {
  CliSpec,
  CommandContext,
  CommandOutcome,
  CommandSpec,
  OptionSpec,
} from "../shared/cli.js";
import { GIT_EXIT } from "../shared/exit-codes.js";
import { loadGitConfig } from "./config/config.js";
import { refusing, repositoryRoot } from "./commands/common.js";
import { createCommitCommand } from "./commands/commit.js";
import { createConfigCommand } from "./commands/config-init.js";
import { createFinishCommand } from "./commands/finish.js";
import { createHooksCommand } from "./commands/hooks.js";
import { createHotfixCommand } from "./commands/hotfix.js";
import { createIntegrateCommand } from "./commands/integrate.js";
import { createMigrateCommand } from "./commands/migrate.js";
import { createPrCommand } from "./commands/pr.js";
import { createPublishCommand } from "./commands/publish.js";
import { createReleaseCommand } from "./commands/release.js";
import {
  createIntentStartCommand,
  createStartCommands,
} from "./commands/start.js";
import type { GitCliDeps } from "./commands/start-context.js";
import { createStatusCommand } from "./commands/status.js";
import { createSyncCommand } from "./commands/sync.js";
import { checkId, type IdKind } from "./ids/check.js";
import {
  assertIdentifier,
  newBoltId,
  newIntentId,
  validateSlug,
} from "./ids/ids.js";

// EN: Command specification of `aidlc-git`: subcommand tree, options and result schema.
// RU: Описание команд `aidlc-git`: дерево подкоманд, опции и схема результата.

const KINDS = ["intent", "unit", "bolt", "story"] as const;

const KIND_OPTION: OptionSpec = {
  type: "string",
  description: "Kind of the id",
  required: true,
  choices: KINDS,
};

async function runNew(context: CommandContext): Promise<CommandOutcome> {
  const kind = context.requireString("kind") as IdKind;
  const slug = context.requireString("slug");
  const done = (id: string): CommandOutcome => ({
    result: { result: { kind, id } },
    text: id,
  });
  // EN: Arguments are validated first (exit 2); then the repository is required for every kind (exit 3).
  // RU: Сначала проверяются аргументы (код 2); затем для любого вида требуется репозиторий (код 3).
  if (kind === "bolt") {
    const intent = context.requireString("intent");
    const unit = context.requireString("unit");
    assertIdentifier(intent, "intent id");
    validateSlug(unit, "unit slug");
    validateSlug(slug, "bolt slug");
    return refusing(context, async () =>
      done(
        await newBoltId({
          root: await repositoryRoot(context),
          intent,
          unit,
          slug,
        }),
      ),
    );
  }
  const id = kind === "intent" ? newIntentId(slug) : validateSlug(slug);
  return refusing(context, async () => {
    await repositoryRoot(context);
    return done(id);
  });
}

async function runCheck(context: CommandContext): Promise<CommandOutcome> {
  const kind = context.requireString("kind") as IdKind;
  const id = context.requireString("id");
  const intent = context.getString("intent");
  const unit = context.getString("unit");
  return refusing(context, async () => {
    const root = await repositoryRoot(context);
    const config = await loadGitConfig(root);
    const outcome = await checkId({
      root,
      kind,
      id,
      config,
      fetch: !context.getFlag("no-fetch"),
      ...(intent === undefined ? {} : { intent }),
      ...(unit === undefined ? {} : { unit }),
    });
    for (const warning of outcome.warnings) {
      context.logger.warn(warning);
    }
    const lines = [
      outcome.status,
      ...outcome.locations.map((path) => `  ${path}`),
    ];
    return {
      exitCode:
        outcome.status === "free"
          ? GIT_EXIT.OK
          : outcome.status === "taken"
            ? GIT_EXIT.TAKEN
            : GIT_EXIT.INCOMPLETE,
      result: {
        result: {
          kind,
          id,
          status: outcome.status,
          locations: outcome.locations,
          warnings: outcome.warnings,
        },
      },
      text: lines.join("\n"),
    };
  });
}

// EN: The `intent` command group with `intent start` before the subcommands it already has (`intent finish`).
// RU: Группа команд `intent` с `intent start` перед уже имеющимися подкомандами (`intent finish`).
function withIntentStart(group: CommandSpec, deps: GitCliDeps): CommandSpec {
  return {
    ...group,
    subcommands: [createIntentStartCommand(deps), ...(group.subcommands ?? [])],
  };
}

/**
 * EN: Command line specification of `aidlc-git`; command data goes under `result`, refusals under `problems`.
 * RU: Описание командной строки `aidlc-git`; данные команды помещаются в `result`, отказы - в `problems`.
 */
export function createGitCli(deps: GitCliDeps = {}): CliSpec {
  return {
    name: "aidlc-git",
    summary: "Git workflow tool: hashed ids, branch names and commit rules.",
    resultSchema: "aidlc-git-result/v1",
    commands: [
      {
        name: "id",
        summary: "Generate and check ids of intents, units, bolts and stories",
        subcommands: [
          {
            name: "new",
            summary:
              "Generate an id (intent and bolt ids carry the intent hash)",
            options: {
              kind: KIND_OPTION,
              slug: {
                type: "string",
                description: "Kebab-case slug of the new id",
                required: true,
                valueName: "slug",
              },
              intent: {
                type: "string",
                description: "Intent id (kind bolt)",
                valueName: "intent-id",
              },
              unit: {
                type: "string",
                description: "Unit slug (kind bolt)",
                valueName: "unit-slug",
              },
            },
            run: runNew,
          },
          {
            name: "check",
            summary:
              "Check that an id is free in the work tree, the base branch, branch names and worktrees",
            options: {
              kind: KIND_OPTION,
              id: {
                type: "string",
                description: "Id to check",
                required: true,
                valueName: "id",
              },
              intent: {
                type: "string",
                description: "Owning intent id (kinds unit, story, bolt)",
                valueName: "intent-id",
              },
              unit: {
                type: "string",
                description: "Owning unit slug (kind story)",
                valueName: "unit-slug",
              },
              "no-fetch": {
                type: "boolean",
                description: "Skip git fetch --prune before the check",
              },
            },
            run: runCheck,
          },
        ],
      },
      ...createStartCommands(deps),
      createCommitCommand(),
      createIntegrateCommand(deps),
      createSyncCommand(deps),
      createStatusCommand(),
      withIntentStart(createFinishCommand(deps), deps),
      createPrCommand(deps),
      createPublishCommand(deps),
      createReleaseCommand(deps),
      createHotfixCommand(deps),
      createConfigCommand(),
      createHooksCommand(),
      createMigrateCommand(),
    ],
  };
}

/**
 * EN: Specification with the real Orca client and the system clock.
 * RU: Описание с настоящим клиентом Orca и системными часами.
 */
export const gitCliSpec: CliSpec = createGitCli();

export type { GitCliDeps };
