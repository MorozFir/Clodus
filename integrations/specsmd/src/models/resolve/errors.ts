// EN: Errors of the model resolution pipeline.
// RU: Ошибки конвейера разрешения моделей.
import { AidlcError } from "../../shared/errors.js";
import { GATE_EXIT } from "../../shared/exit-codes.js";
import type { Tier } from "../config/scales.js";

// EN: Sentinel raised by function bodies that are not implemented yet.
// RU: Сентинел, который выбрасывают еще не реализованные тела функций.
export class NotImplementedError extends Error {
  constructor(what: string) {
    super(`not implemented: ${what}`);
    this.name = "NotImplementedError";
  }
}

// EN: Raises the sentinel; the arguments are accepted so stub parameters stay used.
// RU: Выбрасывает сентинел; аргументы принимаются, чтобы параметры заглушек оставались использованными.
export function notImplemented(
  what: string,
  ...args: readonly unknown[]
): never {
  throw new NotImplementedError(`${what}/${String(args.length)}`);
}

export interface ResolutionErrorFields {
  // EN: Stage that could not be resolved; `null` when several stages failed (freeze).
  // RU: Стадия, которую не удалось разрешить; `null`, если не удалось несколько стадий (freeze).
  readonly stage?: string;
  readonly tier?: Tier;
  // EN: Excluded candidates that were tried, sorted.
  // RU: Исключенные кандидаты, которые были перебраны, по возрастанию.
  readonly unavailable?: readonly string[];
  // EN: Failed stages of a freeze, sorted.
  // RU: Стадии freeze, завершившиеся ошибкой, по возрастанию.
  readonly stages?: readonly string[];
}

/**
 * EN: A stage cannot be resolved to a valid model; exit code 3.
 * RU: Стадию не удалось разрешить в допустимую модель; код завершения 3.
 */
export class ResolutionError extends AidlcError {
  readonly stage: string | null;
  readonly tier: Tier | null;
  readonly unavailable: readonly string[];
  readonly stages: readonly string[];

  constructor(message: string, fields: ResolutionErrorFields = {}) {
    super("model-resolution", message, { exitCode: GATE_EXIT.FAIL });
    this.stage = fields.stage ?? null;
    this.tier = fields.tier ?? null;
    this.unavailable = fields.unavailable ?? [];
    this.stages = fields.stages ?? [];
  }
}
