// EN: Reading rule of the pin of a bolt: `models.pin`, else the legacy `executor` field.
// RU: Правило чтения пина болта: `models.pin`, иначе устаревшее поле `executor`.
import type { Pin } from "./types.js";

// EN: Sentinel of a stub body; the implementation replaces the stub.
// RU: Сигнальная ошибка тела-заглушки; реализация заменяет заглушку.
class NotImplementedError extends Error {
  constructor(what: string) {
    super(`${what} is not implemented`);
    this.name = "NotImplementedError";
  }
}

export const LEGACY_PIN_SOURCE = "pin(legacy)";

export interface BoltPinOptions {
  readonly knownStages?: ReadonlySet<string>;
  readonly knownModels: ReadonlySet<string>;
}

export interface BoltPin {
  readonly pin: Pin | null;
  readonly legacy: boolean;
  readonly notes: string[];
  readonly warnings: string[];
}

/**
 * EN: `models.pin` when set (a warning when `executor` is also present), else `executor` as a model pin of a known model.
 * RU: `models.pin`, если задан (с предупреждением при наличии `executor`), иначе `executor` как пин известной модели.
 */
export function readBoltPin(
  frontmatter: unknown,
  options: BoltPinOptions,
): BoltPin {
  throw new NotImplementedError(
    `readBoltPin/${typeof frontmatter}/${String(options.knownModels.size)}`,
  );
}
