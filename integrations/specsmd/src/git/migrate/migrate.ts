import type { GitConfig } from "../config/config.js";

// EN: Migration of the `git:` blocks of `memory-bank/intents/*/requirements.md` and `memory-bank/bolts/*/bolt.md` of the
// EN: current work tree to schema `aidlc-git-state/v2`: every file is planned first, refusals stop the run before any
// EN: write, and each changed file is rewritten atomically with only the bytes of its block changed.
// RU: Миграция блоков `git:` файлов `memory-bank/intents/*/requirements.md` и `memory-bank/bolts/*/bolt.md` текущего
// RU: рабочего дерева на схему `aidlc-git-state/v2`: сначала планируется каждый файл, отказы останавливают запуск до
// RU: любой записи, и каждый измененный файл атомарно переписывается с изменением только байтов его блока.

/**
 * EN: Raised by a body that is not implemented yet.
 * RU: Выбрасывается телом, которое еще не реализовано.
 */
export class NotImplementedError extends Error {
  constructor(message = "not implemented") {
    super(message);
    this.name = "NotImplementedError";
  }
}

/**
 * EN: Kind of a migrated file.
 * RU: Вид мигрируемого файла.
 */
export type MigrationKind = "intent" | "bolt";

/**
 * EN: One file that the migration changes: its repository-relative path and the keys of its block removed and added.
 * RU: Один файл, который меняет миграция: путь относительно корня репозитория и удаляемые и добавляемые ключи блока.
 */
export interface MigrationFile {
  readonly path: string;
  readonly kind: MigrationKind;
  readonly removed: readonly string[];
  readonly added: readonly string[];
}

/**
 * EN: Plan of a migration run: the files to change, the complete bolts without an integration, warnings, and refusals
 * EN: (integration mismatch, unmerged old work branch, unparsable frontmatter, symbolic link, uncommitted file).
 * RU: План запуска миграции: изменяемые файлы, завершенные болты без интеграции, предупреждения и отказы
 * RU: (несовпадение интеграции, неслитая старая рабочая ветка, неразбираемый frontmatter, символическая ссылка,
 * RU: незакоммиченный файл).
 */
export interface MigrationPlan {
  readonly files: readonly MigrationFile[];
  readonly notIntegrated: readonly string[];
  readonly warnings: readonly string[];
  readonly refusals: readonly string[];
}

/**
 * EN: Input of the planning step.
 * RU: Входные данные шага планирования.
 */
export interface MigrationOptions {
  /** EN: Root of the work tree. RU: Корень рабочего дерева. */
  readonly root: string;
  /** EN: Validated project configuration. RU: Проверенная конфигурация проекта. */
  readonly config: GitConfig;
  /** EN: Dry run: no uncommitted-files check, nothing written. RU: Пробный запуск: без проверки незакоммиченных файлов, ничего не пишется. */
  readonly dryRun: boolean;
}

/**
 * EN: Plans the migration of every intent and bolt record of the work tree without writing anything.
 * RU: Планирует миграцию каждой записи интента и болта рабочего дерева, ничего не записывая.
 */
export function planMigration(
  options: MigrationOptions,
): Promise<MigrationPlan> {
  return Promise.reject(
    new NotImplementedError(
      `planMigration ${options.root} ${String(options.dryRun)}`,
    ),
  );
}

/**
 * EN: Writes the files of a plan that has no refusal; each file is replaced atomically.
 * RU: Записывает файлы плана без отказов; каждый файл заменяется атомарно.
 */
export function applyMigration(
  root: string,
  plan: MigrationPlan,
): Promise<void> {
  return Promise.reject(
    new NotImplementedError(
      `applyMigration ${root} ${String(plan.files.length)}`,
    ),
  );
}
