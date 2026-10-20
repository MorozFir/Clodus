import type {
  CommandContext,
  CommandOutcome,
  CommandSpec,
} from "../../shared/cli.js";
import { GIT_EXIT } from "../../shared/exit-codes.js";
import { loadGitConfig } from "../config/config.js";
import {
  applyMigration,
  planMigration,
  type MigrationFile,
  type MigrationPlan,
} from "../migrate/migrate.js";
import { refusing, repositoryRoot } from "./common.js";

// EN: Command `migrate`: rewrites the `git:` blocks of the intents and bolts of the current work tree to schema
// EN: `aidlc-git-state/v2` without committing; `--dry-run` only reports the files that would change.
// RU: Команда `migrate`: переписывает блоки `git:` интентов и болтов текущего рабочего дерева на схему
// RU: `aidlc-git-state/v2` без коммита; `--dry-run` только сообщает файлы, которые изменились бы.

const keyList = (keys: readonly string[]): string =>
  keys.length === 0 ? "none" : keys.join(", ");

// EN: The line of a changed file: its path and the keys of its block removed and added.
// RU: Строка измененного файла: его путь и удаленные и добавленные ключи его блока.
const fileLine = (file: MigrationFile): string =>
  `${file.path}: removed ${keyList(file.removed)}; added ${keyList(file.added)}`;

// EN: The text report: one line per changed file, one line per complete bolt without an integration and the count.
// RU: Текстовый отчет: строка на каждый измененный файл, строка на каждый завершенный болт без интеграции и счетчик.
function report(plan: MigrationPlan, dryRun: boolean): string {
  const count = String(plan.files.length);
  return [
    ...plan.files.map(fileLine),
    ...plan.notIntegrated.map((bolt) => `not integrated: ${bolt}`),
    dryRun ? `${count} files would change` : `${count} files changed`,
  ].join("\n");
}

async function runMigrate(context: CommandContext): Promise<CommandOutcome> {
  const dryRun = context.getFlag("dry-run");
  return refusing(context, async () => {
    const root = await repositoryRoot(context);
    const config = await loadGitConfig(root);
    const plan = await planMigration({ root, config, dryRun });
    for (const warning of plan.warnings) {
      context.logger.warn(warning);
    }
    if (plan.refusals.length > 0) {
      for (const refusal of plan.refusals) {
        context.logger.error(refusal);
      }
      return {
        exitCode: GIT_EXIT.REFUSED,
        result: { problems: [...plan.refusals] },
      };
    }
    if (!dryRun) {
      await applyMigration(root, plan);
    }
    return {
      result: {
        result: {
          dry_run: dryRun,
          files: plan.files.map((file) => ({
            path: file.path,
            kind: file.kind,
            removed: [...file.removed],
            added: [...file.added],
          })),
          not_integrated: [...plan.notIntegrated],
          warnings: [...plan.warnings],
          changed: plan.files.length,
        },
      },
      text: report(plan, dryRun),
    };
  });
}

export function createMigrateCommand(): CommandSpec {
  return {
    name: "migrate",
    summary:
      "Rewrite the git blocks of intents and bolts of the work tree to schema aidlc-git-state/v2",
    options: {
      "dry-run": {
        type: "boolean",
        description: "Report the files that would change and write nothing",
      },
    },
    run: runMigrate,
  };
}
