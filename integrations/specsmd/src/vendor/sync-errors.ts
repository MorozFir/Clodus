import { AidlcError, type AidlcErrorOptions } from "../shared/errors.js";
import { SYNC_EXIT } from "../shared/exit-codes.js";

// EN: Typed errors of `aidlc-sync` mapped to the exit codes of design section 3.7.
// RU: Типизированные ошибки `aidlc-sync`, отображаемые в коды завершения из раздела 3.7 дизайна.

/**
 * EN: Pristine hash/tree/npm checksum mismatch, invalid manifest, or an unusable environment; exit code 5.
 * RU: Несовпадение хеша/дерева/контрольной суммы npm, некорректный манифест или непригодное окружение; код 5.
 */
export class ProvenanceError extends AidlcError {
  constructor(message: string, options: AidlcErrorOptions = {}) {
    super("provenance", message, {
      exitCode: SYNC_EXIT.PROVENANCE,
      ...options,
    });
  }
}

/**
 * EN: Working files differ from pristine + patches; exit code 4.
 * RU: Рабочие файлы отличаются от pristine + патчи; код 4.
 */
export class DriftError extends AidlcError {
  readonly paths: readonly string[];

  constructor(
    message: string,
    paths: readonly string[],
    options: AidlcErrorOptions = {},
  ) {
    super("drift", message, { exitCode: SYNC_EXIT.DRIFT, ...options });
    this.paths = paths;
  }
}

/**
 * EN: A patch does not apply exactly to its base; exit code 4.
 * RU: Патч не применяется точно к своей базе; код 4.
 */
export class PatchApplyError extends AidlcError {
  readonly patchId: string | undefined;
  readonly path: string | undefined;

  constructor(
    message: string,
    where: { patchId?: string; path?: string } = {},
    options: AidlcErrorOptions = {},
  ) {
    super("patch-apply", message, { exitCode: SYNC_EXIT.DRIFT, ...options });
    this.patchId = where.patchId;
    this.path = where.path;
  }
}

/**
 * EN: A patch file is malformed or uses an unsupported form; exit code 5.
 * RU: Файл патча некорректен или использует неподдерживаемую форму; код 5.
 */
export class PatchFormatError extends AidlcError {
  constructor(message: string, options: AidlcErrorOptions = {}) {
    super("patch-format", message, {
      exitCode: SYNC_EXIT.PROVENANCE,
      ...options,
    });
  }
}

/**
 * EN: An overlay path collides with a mapped upstream path; exit code 6.
 * RU: Путь overlay пересекается с отображенным путем upstream; код 6.
 */
export class CollisionError extends AidlcError {
  readonly paths: readonly string[];

  constructor(
    message: string,
    paths: readonly string[],
    options: AidlcErrorOptions = {},
  ) {
    super("collision", message, { exitCode: SYNC_EXIT.COLLISION, ...options });
    this.paths = paths;
  }
}

/**
 * EN: The upgrade stopped with merge conflicts; exit code 3.
 * RU: Обновление остановлено из-за конфликтов слияния; код 3.
 */
export class ConflictError extends AidlcError {
  readonly paths: readonly string[];

  constructor(
    message: string,
    paths: readonly string[],
    options: AidlcErrorOptions = {},
  ) {
    super("conflict", message, { exitCode: SYNC_EXIT.CONFLICT, ...options });
    this.paths = paths;
  }
}

/**
 * EN: Exit code for a set of findings: provenance (5) over collision (6) over drift (4).
 * RU: Код завершения для набора находок: provenance (5) важнее collision (6), важнее drift (4).
 */
export function worstExit(codes: readonly number[]): number {
  for (const code of [
    SYNC_EXIT.PROVENANCE,
    SYNC_EXIT.COLLISION,
    SYNC_EXIT.CONFLICT,
    SYNC_EXIT.DRIFT,
  ] as const) {
    if (codes.includes(code)) {
      return code;
    }
  }
  return SYNC_EXIT.OK;
}
