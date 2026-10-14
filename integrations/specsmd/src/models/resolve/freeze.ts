// EN: Frozen per-bolt assignment `models/assignment.json` (`aidlc-model-assignment/v1`).
// RU: Замороженное назначение болта `models/assignment.json` (`aidlc-model-assignment/v1`).
import { notImplemented } from "./errors.js";
import type { FrozenAssignment, ResolveContext } from "./types.js";

export const ASSIGNMENT_SCHEMA = "aidlc-model-assignment/v1";

// EN: Path relative to the bolt directory.
// RU: Путь относительно каталога болта.
export const ASSIGNMENT_FILE = "models/assignment.json";

export interface FreezeOptions extends ResolveContext {
  readonly boltDir: string;
  readonly boltId: string;
  readonly boltType: string;
  readonly force?: boolean;
  readonly now?: () => Date;
}

/**
 * EN: Stage keys of a bolt type (plus the six `verify.*` roles for the tdd-verified type); unknown type is a
 * EN: `ModelConfigError`.
 * RU: Ключи стадий типа болта (плюс шесть ролей `verify.*` для tdd-verified); неизвестный тип - `ModelConfigError`.
 */
export function boltTypeStages(boltType: string): string[] {
  return notImplemented("boltTypeStages", boltType);
}

/**
 * EN: Resolves every stage first, then writes the file atomically; a failing stage writes nothing; an existing file
 * EN: without `force` is a `ModelConfigError`.
 * RU: Сначала разрешает все стадии, затем атомарно пишет файл; ошибка стадии ничего не пишет; существующий файл без
 * RU: `force` - это `ModelConfigError`.
 */
export function freezeBolt(options: FreezeOptions): Promise<FrozenAssignment> {
  return notImplemented("freezeBolt", options);
}

/**
 * EN: The frozen assignment of a bolt directory; `null` for a missing file; an invalid file is a `ModelConfigError`.
 * RU: Замороженное назначение каталога болта; `null`, если файла нет; некорректный файл - `ModelConfigError`.
 */
export function readFrozenAssignment(boltDir: string): FrozenAssignment | null {
  return notImplemented("readFrozenAssignment", boltDir);
}
