// EN: Reading rule of the pin of a bolt: `models.pin`, else the legacy `executor` field.
// EN: Rule: a string `executor: <model>` without `models.pin` is read as `models.pin: { model: <model> }` for every
// EN: stage when the model is one of the models of the client; the model provenance is then `pin(legacy)`. An unknown
// EN: model is ignored with a note. With both fields `models.pin` wins and a warning is returned. `bolt.md` is never
// EN: rewritten by the reading rule.
// RU: Правило чтения пина болта: `models.pin`, иначе устаревшее поле `executor`.
// RU: Правило: строка `executor: <model>` без `models.pin` читается как `models.pin: { model: <model> }` для всех
// RU: стадий, если модель входит в модели клиента; источник модели тогда `pin(legacy)`. Неизвестная модель
// RU: игнорируется с примечанием. При наличии обоих полей побеждает `models.pin` и возвращается предупреждение.
// RU: Правило чтения `bolt.md` не переписывает.
import { MODEL_ID_PATTERN, isRecord } from "../config/check.js";
import { readBoltModels } from "./bolt.js";
import type { Pin } from "./types.js";

export const LEGACY_PIN_SOURCE = "pin(legacy)";

export interface BoltPinOptions {
  readonly knownStages?: ReadonlySet<string>;
  readonly knownModels: ReadonlySet<string>;
  // EN: Client named in the note of an ignored executor.
  // RU: Клиент, названный в примечании об игнорируемом executor.
  readonly client?: string;
}

export interface BoltPin {
  readonly pin: Pin | null;
  readonly legacy: boolean;
  readonly notes: string[];
  readonly warnings: string[];
}

// EN: Note of an executor that is not a model of the client; the value is echoed only when it is a valid model id.
// RU: Примечание об executor, не являющемся моделью клиента; значение выводится, только если это корректный id модели.
function ignoredNote(executor: unknown, client: string | undefined): string {
  const owner = client === undefined ? "client" : `client ${client}`;
  return typeof executor === "string" && MODEL_ID_PATTERN.test(executor)
    ? `ignored: executor ${executor} (not a model of ${owner})`
    : `ignored: executor (not a model id of ${owner})`;
}

/**
 * EN: `models.pin` when set (a warning when `executor` is also present), else `executor` as a model pin of a known model.
 * RU: `models.pin`, если задан (с предупреждением при наличии `executor`), иначе `executor` как пин известной модели.
 */
export function readBoltPin(
  frontmatter: unknown,
  options: BoltPinOptions,
): BoltPin {
  const { pin } = readBoltModels(
    frontmatter,
    options.knownStages === undefined
      ? {}
      : { knownStages: options.knownStages },
  );
  const executor: unknown = isRecord(frontmatter)
    ? frontmatter["executor"]
    : undefined;
  const present =
    executor !== undefined && executor !== null && executor !== "";
  if (pin !== null) {
    return {
      pin,
      legacy: false,
      notes: [],
      warnings: present ? ["executor ignored, models.pin wins"] : [],
    };
  }
  if (!present) {
    return { pin: null, legacy: false, notes: [], warnings: [] };
  }
  if (typeof executor === "string" && options.knownModels.has(executor)) {
    return {
      pin: { model: executor },
      legacy: true,
      notes: [],
      warnings: [],
    };
  }
  return {
    pin: null,
    legacy: false,
    notes: [ignoredNote(executor, options.client)],
    warnings: [],
  };
}
