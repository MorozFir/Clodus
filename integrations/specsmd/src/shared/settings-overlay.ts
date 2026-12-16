// EN: Personal overlay `memory-bank/<name>.local.yaml` over `memory-bank/<name>.yaml` and the key classification of the
// EN: settings files.
// RU: Персональное наложение `memory-bank/<name>.local.yaml` поверх `memory-bank/<name>.yaml` и классификация ключей
// RU: файлов настроек.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "yaml";

// EN: Settings files under `memory-bank/` covered by the classification.
// RU: Файлы настроек в `memory-bank/`, охваченные классификацией.
export type SettingsFile =
  "git.yaml" | "execution.yaml" | "autonomy.yaml" | "model-selection.yaml";

// EN: Class of a top-level key: `project` only in the committed file, `personal` only in the personal file, `both` in
// EN: either of them.
// RU: Класс ключа верхнего уровня: `project` только в файле проекта, `personal` только в персональном файле, `both` в
// RU: любом из них.
export type KeyClass = "project" | "personal" | "both";

// EN: Builds one row of the table from the keys of each class.
// RU: Строит одну строку таблицы из ключей каждого класса.
function classified(
  groups: Partial<Record<KeyClass, readonly string[]>>,
): Readonly<Record<string, KeyClass>> {
  return Object.fromEntries(
    Object.entries(groups).flatMap(([keyClass, keys]) =>
      keys.map((key) => [key, keyClass as KeyClass]),
    ),
  );
}

/**
 * EN: Classification table: top-level key -> class for each settings file; nested keys take the class of their
 * EN: top-level key.
 * RU: Таблица классификации: ключ верхнего уровня -> класс для каждого файла настроек; вложенные ключи получают класс
 * RU: своего ключа верхнего уровня.
 */
export const SETTINGS_KEYS: Readonly<
  Record<SettingsFile, Readonly<Record<string, KeyClass>>>
> = {
  "git.yaml": classified({
    project: [
      "target_branch",
      "base_branch",
      "protected_branches",
      "remote",
      "bolt_branches",
      "bolt_integration",
      "merge_strategy",
      "pr_tool",
      "name_max_length",
      "commit",
      "merge_request",
      "suite",
    ],
    both: ["schema", "worktree_provider", "worktree_root"],
  }),
  "execution.yaml": classified({
    project: [
      "orca_required",
      "accept_coordinator_prompts",
      "audit_log",
      "subagent_resume",
    ],
    both: [
      "schema",
      "backend",
      "cost",
      "max_parallel_bolts",
      "verifiers_per_bolt",
      "max_parallel_refuters",
      "min_free_memory_mb",
      "tests",
    ],
  }),
  "autonomy.yaml": classified({
    project: ["default_level", "history"],
    both: ["schema", "notify"],
  }),
  "model-selection.yaml": classified({
    project: [
      "constraints",
      "prices",
      "on_unavailable",
      "default_client",
      "discovery",
      "effort_by_complexity",
      "free_routing",
    ],
    personal: ["client", "executor", "available_models", "unavailable_models"],
    both: ["schema", "clients", "stages", "tiers"],
  }),
};

type Mapping = Readonly<Record<string, unknown>>;

// EN: True for a mapping as the YAML parser builds it.
// RU: Истина для отображения в том виде, как его строит разборщик YAML.
function isMapping(value: unknown): value is Mapping {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * EN: Applies the personal mapping over the base mapping: maps are merged per key, scalars and lists are replaced; a
 * EN: `null` personal mapping (no personal file) leaves the base unchanged. Inputs are not modified, and every key,
 * EN: `__proto__` included, is an own data property of the result.
 * RU: Накладывает персональное отображение поверх базового: отображения объединяются по ключам, скаляры и списки
 * RU: заменяются; `null` (персонального файла нет) оставляет базу без изменений. Входные значения не меняются, и каждый
 * RU: ключ, включая `__proto__`, является собственным свойством результата.
 */
export function overlaySettings(
  base: Mapping,
  personal: Mapping | null,
): Record<string, unknown> {
  const merged = new Map(Object.entries(base));
  for (const [key, value] of Object.entries(personal ?? {})) {
    const before = merged.get(key);
    merged.set(
      key,
      isMapping(value) && isMapping(before)
        ? overlaySettings(before, value)
        : value,
    );
  }
  return Object.fromEntries(merged);
}

// EN: Settings files read by the overlay loader; the model selection has its own loader of the personal file.
// RU: Файлы настроек, читаемые загрузчиком наложения; у выбора моделей свой загрузчик персонального файла.
export type OverlaidFile = Exclude<SettingsFile, "model-selection.yaml">;

// EN: Parsed personal file: its repository-relative path and its keys, all of them allowed in a personal file.
// RU: Разобранный персональный файл: путь относительно репозитория и его ключи, все допустимые в персональном файле.
export interface PersonalDocument {
  readonly file: string;
  readonly document: Mapping;
}

// EN: Builds the configuration error of a loader; `key` is `null` when the problem concerns the whole file.
// RU: Строит ошибку конфигурации загрузчика; `key` равен `null`, если проблема относится ко всему файлу.
export type RefusePersonal = (
  file: string,
  key: string | null,
  problem: string,
  cause?: unknown,
) => Error;

/**
 * EN: Reads the personal file of `settings` under `root`; `null` when the file does not exist, an empty mapping when it
 * EN: is empty. An unreadable file, invalid YAML, a value that is not a mapping, an unknown or `project` key and a
 * EN: `schema` other than `schema` throw the error built by `refuse`.
 * RU: Читает персональный файл для `settings` внутри `root`; `null`, если файла нет, пустое отображение, если он пуст.
 * RU: Нечитаемый файл, неверный YAML, значение, не являющееся отображением, неизвестный ключ или ключ класса `project`
 * RU: и `schema`, отличная от `schema`, бросают ошибку, построенную `refuse`.
 */
export async function readPersonalSettings(
  root: string,
  settings: OverlaidFile,
  schema: string,
  refuse: RefusePersonal,
): Promise<PersonalDocument | null> {
  const file = `memory-bank/${settings.replace(/\.yaml$/, ".local.yaml")}`;
  let text: string;
  try {
    text = await readFile(join(root, file), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }
    throw refuse(file, null, "cannot be read", error);
  }
  let parsed: unknown;
  try {
    parsed = parse(text);
  } catch (error) {
    throw refuse(
      file,
      null,
      `invalid YAML: ${(error as Error).message}`,
      error,
    );
  }
  const document = parsed ?? {};
  if (!isMapping(document)) {
    throw refuse(file, null, "must be a mapping");
  }
  const classes = SETTINGS_KEYS[settings];
  for (const [key, value] of Object.entries(document)) {
    if (!Object.hasOwn(classes, key)) {
      throw refuse(file, key, "unknown key");
    }
    if (classes[key] === "project") {
      throw refuse(
        file,
        key,
        `project key, allowed only in memory-bank/${settings}`,
      );
    }
    if (key === "schema" && value !== schema) {
      throw refuse(file, key, `must be ${schema}`);
    }
  }
  return { file, document };
}

/**
 * EN: Markdown table of every classified key, one line per key with its file and class; the source of the key list in
 * EN: the documentation.
 * RU: Таблица Markdown всех классифицированных ключей, по строке на ключ с файлом и классом; источник списка ключей в
 * RU: документации.
 */
export function renderSettingsKeys(): string {
  const rows = Object.entries(SETTINGS_KEYS).flatMap(([file, classes]) =>
    Object.entries(classes).map(
      ([key, keyClass]) => `| \`${file}\` | \`${key}\` | ${keyClass} |`,
    ),
  );
  return ["| File | Key | Class |", "|------|-----|-------|", ...rows].join(
    "\n",
  );
}
