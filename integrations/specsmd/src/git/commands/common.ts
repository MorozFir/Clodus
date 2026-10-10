import type { CommandContext, CommandOutcome } from "../../shared/cli.js";
import { exec } from "../../shared/exec.js";
import { GIT_EXIT } from "../../shared/exit-codes.js";
import { RefusalError } from "../errors.js";

// EN: Helpers shared by the commands of `aidlc-git`: the repository root and the refusal outcome.
// RU: Вспомогательные функции команд `aidlc-git`: корень репозитория и результат отказа.

/**
 * EN: Repository root of the working directory; outside a repository the command is refused (exit 3).
 * RU: Корень репозитория рабочего каталога; вне репозитория команда отклоняется (код 3).
 */
export async function repositoryRoot(context: CommandContext): Promise<string> {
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

/**
 * EN: Turns a refusal (exit 3) into an outcome with `problems`; the reason also goes to stderr.
 * RU: Превращает отказ (код 3) в результат с `problems`; причина также выводится в stderr.
 */
export async function refusing(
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
