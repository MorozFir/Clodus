/* eslint-disable @typescript-eslint/no-unused-vars, @typescript-eslint/require-await */
// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.
import type { GitConfig } from "../config/config.js";
import type { Change } from "../messages/changes.js";

// EN: Completion checks of `intent finish`: a pure collection of failures.
// RU: Проверки завершенности `intent finish`: чистый сбор нарушений.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

export interface FinishFailure {
  readonly check:
    "bolt" | "unit" | "integration" | "branch" | "docs" | "pattern";
  readonly message: string;
  readonly path?: string;
  readonly line?: number;
  readonly pattern?: string;
  readonly branch?: string;
  readonly bolt?: string;
  readonly unit?: string;
}

export interface FinishInput {
  readonly root: string;
  readonly config: GitConfig;
  readonly intent: string;
  readonly base: string;
}

export interface FinishReport {
  readonly failures: readonly FinishFailure[];
  readonly warnings: readonly string[];
}

/**
 * EN: Paths that the pattern scan never reads: directories end with `/`, files are exact root names.
 * RU: Пути, которые проверка шаблонов не читает: каталоги оканчиваются на `/`, файлы - точные имена в корне.
 */
export const ALLOWED_PATHS: readonly string[] = [];

/**
 * EN: Bolts and units of the intent and the integration records of its stages.
 * RU: Болты и модули интента и записи интеграции его стадий.
 */
export async function checkBolts(_input: FinishInput): Promise<FinishReport> {
  throw new NotImplementedError();
}

/**
 * EN: Work branches of the intent that `HEAD` does not contain.
 * RU: Рабочие ветки интента, которых `HEAD` не содержит.
 */
export async function checkWorkBranches(
  _input: FinishInput,
): Promise<FinishFailure[]> {
  throw new NotImplementedError();
}

/**
 * EN: Docs mirror of the changed paths: `docs/en/<p>` and `docs/ru/<p>`, `README.md` and `README.ru.md`.
 * RU: Зеркало документации по измененным путям: `docs/en/<p>` и `docs/ru/<p>`, `README.md` и `README.ru.md`.
 */
export function checkDocsMirror(_changes: readonly Change[]): FinishFailure[] {
  throw new NotImplementedError();
}

/**
 * EN: Lines added by a `git diff -U0` text that match a pattern, outside `ALLOWED_PATHS`.
 * RU: Строки, добавленные текстом `git diff -U0`, которые совпадают с шаблоном, вне `ALLOWED_PATHS`.
 */
export function scanForbiddenPatterns(
  _diff: string,
  _patterns: readonly string[],
): FinishFailure[] {
  throw new NotImplementedError();
}

/**
 * EN: Runs every check; a failure never hides another.
 * RU: Выполняет все проверки; нарушение никогда не скрывает другое.
 */
export async function runFinishChecks(
  _input: FinishInput,
): Promise<FinishReport> {
  throw new NotImplementedError();
}
