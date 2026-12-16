// EN: Command handlers of the project scope: `clodus install` and `clodus upgrade` for one repository.
// RU: Обработчики команд проектного скоупа: `clodus install` и `clodus upgrade` для одного репозитория.

import {
  NotGitRepositoryError,
  NotInstalledError,
  installProject,
  upgradeProject,
  type ProjectAction,
  type ProjectOptions,
  type ProjectReport,
} from "./engine.js";

/**
 * EN: Exit codes of the project scope handlers; kept conflicts are reported with code 0.
 * RU: Коды выхода обработчиков проектного скоупа; сохраненные конфликты сообщаются с кодом 0.
 */
export const PROJECT_EXIT = {
  ok: 0,
  error: 1,
  notGitRepository: 20,
  notInstalled: 21,
} as const;

/**
 * EN: Plain options object of both handlers.
 * RU: Простой объект параметров обоих обработчиков.
 */
export type ProjectCommandOptions = ProjectOptions;

const LABELS: Readonly<Record<ProjectAction, string>> = {
  create: "create",
  update: "update",
  delete: "delete",
  unchanged: "unchanged",
  "keep-modified": "kept (modified locally)",
  "keep-existing": "kept (seed file exists)",
  "keep-removed-modified": "kept (removed from templates, modified locally)",
  "keep-not-a-file": "kept (not a regular file)",
};

function print(opts: ProjectOptions, text: string): void {
  (opts.out ?? ((line: string) => process.stdout.write(`${line}\n`)))(text);
}

function printReport(opts: ProjectOptions, result: ProjectReport): void {
  const prefix = opts.dryRun ? "would " : "";
  for (const { target, action, diff } of result.items) {
    if (action === "unchanged") {
      continue;
    }
    const verb = ["create", "update", "delete"].includes(action) ? prefix : "";
    print(opts, `${verb}${LABELS[action]}: ${target}`);
    if (diff !== undefined) {
      print(opts, `  diff: ${diff}`);
    }
  }
  if (result.gitignoreChanged) {
    print(opts, `${prefix}update: .gitignore`);
  }
  if (result.manifestChanged) {
    print(opts, `${prefix}update: .clodus/install-manifest.json`);
  }
  if (!result.changed) {
    print(opts, "no changes");
  }
}

function run(
  opts: ProjectOptions,
  action: (o: ProjectOptions) => ProjectReport,
): number {
  try {
    printReport(opts, action(opts));
    return PROJECT_EXIT.ok;
  } catch (error) {
    print(opts, `error: ${error instanceof Error ? error.message : String(error)}`);
    if (error instanceof NotGitRepositoryError) {
      return PROJECT_EXIT.notGitRepository;
    }
    return error instanceof NotInstalledError
      ? PROJECT_EXIT.notInstalled
      : PROJECT_EXIT.error;
  }
}

/**
 * EN: Installs the toolkit files into the project; returns the exit code (0, 1, 20 outside a git repository).
 * RU: Устанавливает файлы инструментария в проект; возвращает код выхода (0, 1, 20 вне git-репозитория).
 */
export function projectInstall(opts: ProjectCommandOptions): Promise<number> {
  return Promise.resolve(run(opts, installProject));
}

/**
 * EN: Upgrades the installed toolkit files; returns the exit code (0, 1, 20 outside a git repository, 21 when
 * EN: the project has no install manifest).
 * RU: Обновляет установленные файлы инструментария; возвращает код выхода (0, 1, 20 вне git-репозитория, 21 при
 * RU: отсутствии манифеста установки).
 */
export function projectUpgrade(opts: ProjectCommandOptions): Promise<number> {
  return Promise.resolve(run(opts, upgradeProject));
}
