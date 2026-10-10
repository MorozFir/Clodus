// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.
/* eslint-disable @typescript-eslint/no-unused-vars */
// EN: Id formats of intents, units, bolts and stories: validation, generation and parsing.
// RU: Форматы идентификаторов интентов, юнитов, болтов и историй: проверка, генерация и разбор.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

/**
 * EN: Parsed intent id: slug and hash, or a legacy id without hash.
 * RU: Разобранный идентификатор интента: slug и хеш либо устаревший идентификатор без хеша.
 */
export type ParsedIntentId =
  { readonly slug: string; readonly hash: string } | { readonly legacy: true };

/**
 * EN: Source of random bytes, same contract as `crypto.randomBytes`.
 * RU: Источник случайных байтов с контрактом `crypto.randomBytes`.
 */
export type RandomBytes = (size: number) => Uint8Array;

export interface NewBoltIdOptions {
  readonly root: string;
  readonly intent: string;
  readonly unit: string;
  readonly slug: string;
}

/**
 * EN: Returns the slug unchanged when it is valid; throws a usage error (exit 2) naming the slug rule otherwise.
 * RU: Возвращает slug без изменений, если он корректен; иначе бросает ошибку использования (код 2) с названием правила.
 */
export function validateSlug(_slug: string): string {
  throw new NotImplementedError();
}

/**
 * EN: New intent id `<slug>-<8 lowercase hex>` from 4 random bytes.
 * RU: Новый идентификатор интента `<slug>-<8 строчных hex>` из 4 случайных байтов.
 */
export function newIntentId(_slug: string, _random?: RandomBytes): string {
  throw new NotImplementedError();
}

/**
 * EN: New bolt id `<unit>-<slug>-<intent hash>`; the hash is read from the intent artifacts.
 * RU: Новый идентификатор болта `<unit>-<slug>-<хеш интента>`; хеш читается из артефактов интента.
 */
// eslint-disable-next-line @typescript-eslint/require-await
export async function newBoltId(_options: NewBoltIdOptions): Promise<string> {
  throw new NotImplementedError();
}

/**
 * EN: Splits an intent id into slug and hash; an id without hash is legacy.
 * RU: Разделяет идентификатор интента на slug и хеш; идентификатор без хеша - устаревший.
 */
export function parseIntentId(_id: string): ParsedIntentId {
  throw new NotImplementedError();
}

/**
 * EN: Bolt segment of a construction branch: the bolt id without the intent hash; legacy bolts keep the full id.
 * RU: Сегмент болта в ветке construction: идентификатор болта без хеша интента; устаревшие болты сохраняют полный идентификатор.
 */
export function boltSegment(_boltId: string, _intentId: string): string {
  throw new NotImplementedError();
}
