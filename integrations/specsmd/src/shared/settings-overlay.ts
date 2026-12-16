// EN: Personal overlay `memory-bank/<name>.local.yaml` over `memory-bank/<name>.yaml` and the key classification of the
// EN: settings files.
// RU: Персональное наложение `memory-bank/<name>.local.yaml` поверх `memory-bank/<name>.yaml` и классификация ключей
// RU: файлов настроек.

/**
 * EN: Raised by a function body that is not implemented yet.
 * RU: Бросается телом функции, которое еще не реализовано.
 */
export class NotImplementedError extends Error {
  constructor(what: string) {
    super(`not implemented: ${what}`);
    this.name = "NotImplementedError";
  }
}

// EN: Settings files under `memory-bank/` covered by the classification.
// RU: Файлы настроек в `memory-bank/`, охваченные классификацией.
export type SettingsFile =
  | "git.yaml"
  | "execution.yaml"
  | "autonomy.yaml"
  | "model-selection.yaml";

// EN: Class of a top-level key: `project` only in the committed file, `personal` only in the personal file, `both` in
// EN: either of them.
// RU: Класс ключа верхнего уровня: `project` только в файле проекта, `personal` только в персональном файле, `both` в
// RU: любом из них.
export type KeyClass = "project" | "personal" | "both";

/**
 * EN: Classification table: top-level key -> class for each settings file; nested keys take the class of their
 * EN: top-level key.
 * RU: Таблица классификации: ключ верхнего уровня -> класс для каждого файла настроек; вложенные ключи получают класс
 * RU: своего ключа верхнего уровня.
 */
export const SETTINGS_KEYS: Readonly<
  Record<SettingsFile, Readonly<Record<string, KeyClass>>>
> = {
  "git.yaml": {},
  "execution.yaml": {},
  "autonomy.yaml": {},
  "model-selection.yaml": {},
};

/**
 * EN: Applies the personal mapping over the base mapping: maps are merged per key, scalars and lists are replaced; a
 * EN: `null` personal mapping (no personal file) leaves the base unchanged. Inputs are not modified.
 * RU: Накладывает персональное отображение на базовое: отображения объединяются по ключам, скаляры и списки
 * RU: заменяются; `null` (персонального файла нет) оставляет базу без изменений. Входные данные не изменяются.
 */
export function overlaySettings(
  base: Readonly<Record<string, unknown>>,
  personal: Readonly<Record<string, unknown>> | null,
): Record<string, unknown> {
  void base;
  void personal;
  throw new NotImplementedError("overlaySettings");
}

/**
 * EN: Key list rendered from `SETTINGS_KEYS`: one line per key naming the file, the key and its class.
 * RU: Список ключей, построенный из `SETTINGS_KEYS`: одна строка на ключ с именем файла, ключа и его классом.
 */
export function renderSettingsKeys(): string {
  throw new NotImplementedError("renderSettingsKeys");
}
