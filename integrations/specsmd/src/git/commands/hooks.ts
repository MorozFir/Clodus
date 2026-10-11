import type { CommandSpec } from "../../shared/cli.js";

// EN: Command `hooks`: explicit installation of the tracked repository git hooks (FR-17).
// RU: Команда `hooks`: явная установка отслеживаемых хуков git репозитория (FR-17).

class NotImplementedError extends Error {
  constructor(what: string) {
    super(`NotImplementedError: ${what}`);
    this.name = "NotImplementedError";
  }
}

const notImplemented = (what: string) => (): never => {
  throw new NotImplementedError(what);
};

/**
 * EN: Command `hooks` with the subcommands `install`, `uninstall` and `status`.
 * RU: Команда `hooks` с подкомандами `install`, `uninstall` и `status`.
 */
export function createHooksCommand(): CommandSpec {
  return {
    name: "hooks",
    summary: "Install, remove and inspect the repository git hooks",
    subcommands: [
      {
        name: "install",
        summary: "Set core.hooksPath to the tracked hooks directory",
        run: notImplemented("hooks install"),
      },
      {
        name: "uninstall",
        summary: "Remove core.hooksPath when it points to the tracked hooks",
        run: notImplemented("hooks uninstall"),
      },
      {
        name: "status",
        summary: "Report the state of the hooks installation",
        run: notImplemented("hooks status"),
      },
    ],
  };
}
