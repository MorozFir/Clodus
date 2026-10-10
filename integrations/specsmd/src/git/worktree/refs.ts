// EN: Stub bodies until implementation; parameters are unused on purpose.
// RU: Заглушки до реализации; параметры намеренно не используются.

/* eslint-disable @typescript-eslint/no-unused-vars, @typescript-eslint/require-await */
// EN: Validation of ref names with `git check-ref-format --branch` before any git side effect.
// RU: Проверка имен ссылок через `git check-ref-format --branch` до любого побочного эффекта git.

class NotImplementedError extends Error {
  constructor() {
    super("NotImplementedError");
    this.name = "NotImplementedError";
  }
}

/**
 * EN: Returns `name` unchanged when git accepts it as a branch name; otherwise throws a refusal (exit 3) naming `what`.
 * RU: Возвращает `name` без изменений, если git принимает его как имя ветки; иначе бросает отказ (код 3) с названием `what`.
 */
export async function assertRefName(
  _name: string,
  _what: string,
): Promise<string> {
  throw new NotImplementedError();
}

/**
 * EN: Same check for a value of `memory-bank/git.yaml`: throws a configuration error (exit 7) naming `key`.
 * RU: Та же проверка для значения `memory-bank/git.yaml`: бросает ошибку конфигурации (код 7) с названием `key`.
 */
export async function assertConfigRefName(
  _value: string,
  _key: string,
): Promise<string> {
  throw new NotImplementedError();
}
