import type {
  CliSpec,
  CommandContext,
  CommandOutcome,
  OptionSpec,
} from "../shared/cli.js";
import { exec } from "../shared/exec.js";
import { GIT_EXIT } from "../shared/exit-codes.js";
import { loadGitConfig } from "./config/config.js";
import { RefusalError } from "./errors.js";
import { createStartCommands } from "./commands/start.js";
import type { GitCliDeps } from "./commands/start-context.js";
import { createStatusCommand } from "./commands/status.js";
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

// EN: Repository root of the working directory; outside a repository the command is refused (exit 3).
// RU: Корень репозитория рабочего каталога; вне репозитория команда отклоняется (код 3).
async function repositoryRoot(context: CommandContext): Promise<string> {
  const ceiling = context.env["GIT_CEILING_DIRECTORIES"];
  const result = await exec(["git", "rev-parse", "--show-toplevel"], {
    cwd: context.cwd,
    env: {
      GIT_TERMINAL_PROMPT: "0",
      LC_ALL: "C",
      ...(ceiling === undefined ? {} : { GIT_CEILING_DIRECTORIES: ceiling }),
    },
  });
  const root = result.stdout.trim();
  if (result.status !== 0 || root === "") {
    throw new RefusalError(`${context.cwd} is not inside a git repository`);
  }
  return root;
}

// EN: Turns a refusal (exit 3) into an outcome with `problems`; the reason also goes to stderr.
// RU: Превращает отказ (код 3) в результат с `problems`; причина также выводится в stderr.
async function refusing(
  context: CommandContext,
  action: () => Promise<CommandOutcome>,
): Promise<CommandOutcome> {
  try {
    return await action();
  } catch (error) {
    if (error instanceof RefusalError) {
      context.logger.error(error.message);
      return {
        exitCode: GIT_EXIT.REFUSED,
        result: { problems: [error.message] },
      };
    }
    throw error;
  }
}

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
      createStatusCommand(),
    ],
  };
}

/**
 * EN: Specification with the real Orca client and the system clock.
 * RU: Описание с настоящим клиентом Orca и системными часами.
 */
export const gitCliSpec: CliSpec = createGitCli();

export type { GitCliDeps };
