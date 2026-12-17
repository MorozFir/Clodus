// EN: Resolution of the effective autonomy level: intent frontmatter `autonomy:` -> project file
// EN: `memory-bank/autonomy.yaml` (`aidlc-autonomy/v1`) -> `supervised`. Every configuration error exits 5 naming the
// EN: file and the key; the level never falls back silently. The level is read at every call, nothing is cached.
// RU: Определение действующего уровня автономности: `autonomy:` во frontmatter намерения -> файл проекта
// RU: `memory-bank/autonomy.yaml` (`aidlc-autonomy/v1`) -> `supervised`. Любая ошибка конфигурации дает код 5 с именем
// RU: файла и ключа; молчаливого отката к другому уровню нет. Уровень читается при каждом вызове, кэша нет.
import { stat, readFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { Document, isMap, parseDocument } from "yaml";
import { AidlcError, UsageError } from "../shared/errors.js";
import { FrontmatterDocument } from "../shared/frontmatter.js";
import {
  overlaySettings,
  readPersonalSettings,
} from "../shared/settings-overlay.js";
import { AutonomyConfigError, IntentNotFoundError } from "./errors.js";
import {
  AUTONOMY_LEVELS,
  DEFAULT_LEVEL,
  isAutonomyLevel,
  type AutonomyLevel,
} from "./rules.js";

// EN: Repository-relative path of the project settings file.
// RU: Путь файла настроек проекта относительно репозитория.
export const PROJECT_FILE = "memory-bank/autonomy.yaml";
// EN: Value of `schema` in the project settings file.
// RU: Значение `schema` в файле настроек проекта.
export const PROJECT_SCHEMA = "aidlc-autonomy/v1";
// EN: Keys allowed at the top level of the project settings file.
// RU: Ключи, допустимые на верхнем уровне файла настроек проекта.
export const PROJECT_KEYS: readonly string[] = [
  "schema",
  "default_level",
  "history",
  "notify",
];
const HISTORY_KEYS: readonly string[] = [
  "from",
  "to",
  "set_by",
  "reason",
  "at",
];

const INTENT_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LEVEL_LIST = AUTONOMY_LEVELS.join("|");

export type LevelSource = "intent" | "project" | "default";

// EN: Effective level and where it comes from.
// RU: Действующий уровень и его источник.
export interface ResolvedLevel {
  readonly level: AutonomyLevel;
  readonly source: LevelSource;
}

// EN: Project default and where it comes from (`default`: the file is absent).
// RU: Уровень проекта по умолчанию и его источник (`default`: файла нет).
export interface ProjectLevel {
  readonly level: AutonomyLevel;
  readonly source: "project" | "default";
}

// EN: One entry of `history` of the project settings file.
// RU: Одна запись `history` файла настроек проекта.
export interface ProjectHistoryEntry {
  readonly from: AutonomyLevel;
  readonly to: AutonomyLevel;
  readonly set_by: string;
  readonly reason: string | null;
  readonly at: string;
}

// EN: Validated project settings file with its YAML document (comments kept for a rewrite).
// RU: Проверенный файл настроек проекта вместе с его YAML-документом (комментарии сохраняются при перезаписи).
export interface ProjectFile {
  readonly level: AutonomyLevel;
  readonly history: readonly ProjectHistoryEntry[];
  readonly document: Document;
}

const isMissing = (error: unknown): boolean =>
  error instanceof Error &&
  "code" in error &&
  (error as NodeJS.ErrnoException).code === "ENOENT";

const describe = (value: unknown): string =>
  value === null || value === undefined ? "empty value" : JSON.stringify(value);

/**
 * EN: Path of `absolute` relative to `root` with `/` separators, for messages.
 * RU: Путь `absolute` относительно `root` с разделителями `/` для сообщений.
 */
export function displayPath(root: string, absolute: string): string {
  const rel = relative(root, absolute);
  return rel === "" || rel.startsWith("..") || isAbsolute(rel)
    ? absolute
    : rel.split(sep).join("/");
}

/**
 * EN: Rejects an intent id that is not a kebab-case slug, so no path can leave `memory-bank/intents/` (exit 2).
 * RU: Отклоняет идентификатор намерения, не являющийся kebab-case, чтобы путь не вышел за `memory-bank/intents/` (код 2).
 */
export function assertIntentId(intent: string): void {
  if (!INTENT_ID.test(intent)) {
    throw new UsageError(
      `invalid intent id ${JSON.stringify(intent)}: expected a kebab-case slug such as "rag-indexing-87d7fac1"`,
    );
  }
}

/**
 * EN: Directory `memory-bank/intents/<intent>/` under `root`; the id is validated first.
 * RU: Каталог `memory-bank/intents/<intent>/` внутри `root`; идентификатор проверяется заранее.
 */
export function intentDir(root: string, intent: string): string {
  assertIntentId(intent);
  return join(root, "memory-bank", "intents", intent);
}

/**
 * EN: `requirements.md` of the intent under `root`.
 * RU: `requirements.md` намерения внутри `root`.
 */
export function requirementsPath(root: string, intent: string): string {
  return join(intentDir(root, intent), "requirements.md");
}

/**
 * EN: True when the intent directory exists under `root`.
 * RU: True, если каталог намерения существует внутри `root`.
 */
export async function intentExists(
  root: string,
  intent: string,
): Promise<boolean> {
  return isDirectory(intentDir(root, intent));
}

async function isDirectory(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory();
  } catch (error) {
    if (
      isMissing(error) ||
      (error as NodeJS.ErrnoException).code === "ENOTDIR"
    ) {
      return false;
    }
    throw error;
  }
}

/**
 * EN: Throws `IntentNotFoundError` (exit 2) when the intent directory does not exist under `root`.
 * RU: Бросает `IntentNotFoundError` (код 2), если каталога намерения нет внутри `root`.
 */
export async function requireIntent(
  root: string,
  intent: string,
): Promise<void> {
  const dir = intentDir(root, intent);
  if (!(await isDirectory(dir))) {
    throw new IntentNotFoundError(intent, displayPath(root, dir));
  }
}

// ---------------------------------------------------------------------------
// EN: Project settings.  RU: Настройки проекта.
// ---------------------------------------------------------------------------

function checkHistory(file: string, value: unknown): ProjectHistoryEntry[] {
  if (value === undefined || value === null) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw new AutonomyConfigError(file, "history", "must be a list");
  }
  return value.map((item: unknown, index): ProjectHistoryEntry => {
    const key = `history[${String(index)}]`;
    if (item === null || typeof item !== "object" || Array.isArray(item)) {
      throw new AutonomyConfigError(file, key, "must be a mapping");
    }
    const entry = item as Record<string, unknown>;
    for (const name of Object.keys(entry)) {
      if (!HISTORY_KEYS.includes(name)) {
        throw new AutonomyConfigError(file, `${key}.${name}`, "unknown key");
      }
    }
    const { from, to, set_by: setBy, reason, at } = entry;
    if (!isAutonomyLevel(from)) {
      throw new AutonomyConfigError(
        file,
        `${key}.from`,
        `invalid value ${describe(from)}: expected ${LEVEL_LIST}`,
      );
    }
    if (!isAutonomyLevel(to)) {
      throw new AutonomyConfigError(
        file,
        `${key}.to`,
        `invalid value ${describe(to)}: expected ${LEVEL_LIST}`,
      );
    }
    if (typeof setBy !== "string" || setBy.trim() === "") {
      throw new AutonomyConfigError(
        file,
        `${key}.set_by`,
        "must be a non-empty string",
      );
    }
    if (reason !== null && typeof reason !== "string") {
      throw new AutonomyConfigError(
        file,
        `${key}.reason`,
        "must be a string or null",
      );
    }
    if (typeof at !== "string" || at === "") {
      throw new AutonomyConfigError(
        file,
        `${key}.at`,
        "must be a non-empty string",
      );
    }
    return { from, to, set_by: setBy, reason, at };
  });
}

// EN: Reads and validates the project file alone; `null` when it does not exist.
// RU: Читает и проверяет только файл проекта; `null`, если его нет.
async function readOwnFile(root: string): Promise<ProjectFile | null> {
  const path = join(root, PROJECT_FILE);
  const file = displayPath(root, path);
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (error) {
    if (isMissing(error)) {
      return null;
    }
    throw new AutonomyConfigError(file, null, "cannot be read", {
      cause: error,
    });
  }
  return parseProjectFile(text, file);
}

// EN: `own` is the project file alone, the only source of a rewrite; `effective` has the personal keys applied.
// RU: `own` - только файл проекта, единственный источник перезаписи; `effective` - с наложенными персональными ключами.
export interface ProjectLayers {
  readonly own: ProjectFile | null;
  readonly effective: ProjectFile | null;
  // EN: `notify` block of the personal file and the path of that file; `null` when it sets no `notify`.
  // RU: Блок `notify` персонального файла и путь этого файла; `null`, если `notify` там не задан.
  readonly personalNotify: {
    readonly file: string;
    readonly block: Readonly<Record<string, unknown>>;
  } | null;
}

/**
 * EN: Reads `memory-bank/autonomy.yaml` under `root` and applies the personal `memory-bank/autonomy.local.yaml`, which
 * EN: never sets the level or the history. A personal `notify` without a project file gives an effective file with the
 * EN: default level.
 * RU: Читает `memory-bank/autonomy.yaml` внутри `root` и накладывает персональный `memory-bank/autonomy.local.yaml`,
 * RU: который никогда не задает уровень и историю. Персональный `notify` без файла проекта дает действующий файл с
 * RU: уровнем по умолчанию.
 */
export async function readProjectLayers(root: string): Promise<ProjectLayers> {
  const own = await readOwnFile(root);
  const personal = await readPersonalSettings(
    root,
    "autonomy.yaml",
    PROJECT_SCHEMA,
    (file, key, problem, cause) =>
      new AutonomyConfigError(file, key, problem, { cause }),
  );
  if (personal === null || !Object.hasOwn(personal.document, "notify")) {
    return { own, effective: own, personalNotify: null };
  }
  const base =
    own === null
      ? { schema: PROJECT_SCHEMA }
      : (own.document.toJS() as Record<string, unknown>);
  const merged = overlaySettings(base, personal.document);
  const notify = merged["notify"];
  if (notify === null || typeof notify !== "object" || Array.isArray(notify)) {
    throw new AutonomyConfigError(personal.file, "notify", "must be a mapping");
  }
  return {
    own,
    effective: {
      level: own?.level ?? DEFAULT_LEVEL,
      history: own?.history ?? [],
      document: new Document(merged),
    },
    // EN: The merged block is a mapping only when the personal one is.
    // RU: Объединенный блок является отображением, только если им является персональный.
    personalNotify: {
      file: personal.file,
      block: personal.document["notify"] as Readonly<Record<string, unknown>>,
    },
  };
}

/**
 * EN: Settings of `root` in effect: `memory-bank/autonomy.yaml` with the personal keys applied; `null` when neither file
 * EN: gives any. Not a source for a rewrite of the project file.
 * RU: Действующие настройки `root`: `memory-bank/autonomy.yaml` с наложенными персональными ключами; `null`, если ни
 * RU: один файл их не задает. Не является источником для перезаписи файла проекта.
 */
export async function readProjectFile(
  root: string,
): Promise<ProjectFile | null> {
  return (await readProjectLayers(root)).effective;
}

/**
 * EN: Validates the text of the project settings file; `file` names it in errors (exit 5 naming the key).
 * RU: Проверяет текст файла настроек проекта; `file` называет его в ошибках (код 5 с именем ключа).
 */
export function parseProjectFile(text: string, file: string): ProjectFile {
  const document = parseDocument(text, { uniqueKeys: true });
  const problem = document.errors[0];
  if (problem !== undefined) {
    throw new AutonomyConfigError(
      file,
      null,
      `invalid YAML: ${problem.message.split("\n")[0] ?? "parse error"}`,
      { cause: problem },
    );
  }
  if (!isMap(document.contents)) {
    throw new AutonomyConfigError(
      file,
      "schema",
      `the file must be a mapping with schema: ${PROJECT_SCHEMA}`,
    );
  }
  const data = document.toJS() as Record<string, unknown>;
  for (const key of Object.keys(data)) {
    if (!PROJECT_KEYS.includes(key)) {
      throw new AutonomyConfigError(
        file,
        key,
        `unknown key; allowed keys: ${PROJECT_KEYS.join(", ")}`,
      );
    }
  }
  if (data["schema"] !== PROJECT_SCHEMA) {
    throw new AutonomyConfigError(
      file,
      "schema",
      data["schema"] === undefined
        ? `is required: ${PROJECT_SCHEMA}`
        : `unknown schema ${describe(data["schema"])}, expected ${PROJECT_SCHEMA}`,
    );
  }
  const level = data["default_level"];
  if (!isAutonomyLevel(level)) {
    throw new AutonomyConfigError(
      file,
      "default_level",
      `invalid value ${describe(level)}: expected ${LEVEL_LIST}`,
    );
  }
  const notify = data["notify"];
  if (
    notify !== undefined &&
    (notify === null || typeof notify !== "object" || Array.isArray(notify))
  ) {
    throw new AutonomyConfigError(file, "notify", "must be a mapping");
  }
  return { level, history: checkHistory(file, data["history"]), document };
}

/**
 * EN: Project default level: `default_level` of `memory-bank/autonomy.yaml`, or `supervised` when the file is absent.
 * RU: Уровень проекта по умолчанию: `default_level` из `memory-bank/autonomy.yaml` или `supervised`, если файла нет.
 */
export async function resolveProjectLevel(root: string): Promise<ProjectLevel> {
  const { own: project } = await readProjectLayers(root);
  return project === null
    ? { level: DEFAULT_LEVEL, source: "default" }
    : { level: project.level, source: "project" };
}

// ---------------------------------------------------------------------------
// EN: Intent level.  RU: Уровень намерения.
// ---------------------------------------------------------------------------

// EN: Parsed `requirements.md` of an intent; `document` is `null` when the file does not exist.
// RU: Разобранный `requirements.md` намерения; `document` равен `null`, если файла нет.
export interface IntentRequirements {
  readonly path: string;
  readonly file: string;
  readonly document: FrontmatterDocument | null;
}

/**
 * EN: Reads `requirements.md` of an existing intent; a malformed frontmatter exits 5 naming the file.
 * RU: Читает `requirements.md` существующего намерения; неверный frontmatter дает код 5 с именем файла.
 */
export async function readRequirements(
  root: string,
  intent: string,
): Promise<IntentRequirements> {
  await requireIntent(root, intent);
  const path = requirementsPath(root, intent);
  const file = displayPath(root, path);
  let bytes: Buffer;
  try {
    bytes = await readFile(path);
  } catch (error) {
    if (isMissing(error)) {
      return { path, file, document: null };
    }
    throw new AutonomyConfigError(file, null, "cannot be read", {
      cause: error,
    });
  }
  return parseRequirements(bytes, path, file);
}

/**
 * EN: Parses the bytes of `requirements.md` (`null`: the file does not exist); a malformed frontmatter exits 5 naming
 * EN: `file`.
 * RU: Разбирает байты `requirements.md` (`null`: файла нет); неверный frontmatter дает код 5 с именем `file`.
 */
export function parseRequirements(
  bytes: Buffer | null,
  path: string,
  file: string,
): IntentRequirements {
  if (bytes === null) {
    return { path, file, document: null };
  }
  try {
    return {
      path,
      file,
      document: FrontmatterDocument.parse(bytes, { allowMissing: true }),
    };
  } catch (error) {
    if (error instanceof AidlcError) {
      throw new AutonomyConfigError(file, "frontmatter", error.message, {
        cause: error,
      });
    }
    throw error;
  }
}

/**
 * EN: Effective level from a parsed `requirements.md` and project file: the intent key, else the project default, else
 * EN: `supervised`.
 * RU: Действующий уровень по разобранным `requirements.md` и файлу проекта: ключ намерения, иначе уровень проекта,
 * RU: иначе `supervised`.
 */
export function levelOf(
  requirements: IntentRequirements,
  project: ProjectFile | null,
): ResolvedLevel {
  const own = intentLevelOf(requirements);
  if (own !== null) {
    return { level: own, source: "intent" };
  }
  return project === null
    ? { level: DEFAULT_LEVEL, source: "default" }
    : { level: project.level, source: "project" };
}

/**
 * EN: Value of `autonomy:` of the intent frontmatter, or `null` when the key or the frontmatter is absent.
 * RU: Значение `autonomy:` во frontmatter намерения либо `null`, если ключа или frontmatter нет.
 */
export function intentLevelOf(
  requirements: IntentRequirements,
): AutonomyLevel | null {
  const document = requirements.document;
  if (document === null || !document.has("autonomy")) {
    return null;
  }
  const value = document.get("autonomy");
  if (!isAutonomyLevel(value)) {
    throw new AutonomyConfigError(
      requirements.file,
      "autonomy",
      `invalid value ${describe(value)}: expected ${LEVEL_LIST}`,
    );
  }
  return value;
}

/**
 * EN: Effective level of an intent: its `autonomy:` key, else the project default, else `supervised`. Both the intent
 * EN: and the project file are validated at every call. Exit 2 for an invalid id or a missing intent directory.
 * RU: Действующий уровень намерения: его ключ `autonomy:`, иначе уровень проекта, иначе `supervised`. Намерение и файл
 * RU: проекта проверяются при каждом вызове. Код 2 для неверного идентификатора или отсутствующего каталога намерения.
 */
export async function resolveLevel(
  root: string,
  intent: string,
): Promise<ResolvedLevel> {
  const requirements = await readRequirements(root, intent);
  const own = intentLevelOf(requirements);
  const project = await resolveProjectLevel(root);
  return own === null ? project : { level: own, source: "intent" };
}

/**
 * EN: Coordinator work tree of an intent (interpretation 7): `git.topic_worktree` of its `requirements.md` under `root`
 * EN: when the intent directory exists there, the key is set and names an existing directory; otherwise `root` (the
 * EN: current work tree). A relative value is resolved against `root`; a value that is not a non-empty string, or a
 * EN: `git` block that is not a mapping, exits 5 naming the key.
 * RU: Рабочее дерево координатора для намерения (интерпретация 7): `git.topic_worktree` из его `requirements.md` внутри
 * RU: `root`, если каталог намерения там есть, ключ задан и указывает на существующий каталог; иначе `root` (текущее
 * RU: рабочее дерево). Относительное значение разрешается от `root`; значение, не являющееся непустой строкой, или
 * RU: блок `git`, не являющийся отображением, дает код 5 с именем ключа.
 */
export async function coordinatorRoot(
  root: string,
  intent: string,
): Promise<string> {
  if (!(await intentExists(root, intent))) {
    return root;
  }
  const requirements = await readRequirements(root, intent);
  const git = requirements.document?.get("git");
  if (git === undefined || git === null) {
    return root;
  }
  if (typeof git !== "object" || Array.isArray(git)) {
    throw new AutonomyConfigError(
      requirements.file,
      "git",
      "must be a mapping",
    );
  }
  const topic = (git as Record<string, unknown>)["topic_worktree"];
  if (topic === undefined || topic === null) {
    return root;
  }
  if (typeof topic !== "string" || topic.trim() === "") {
    throw new AutonomyConfigError(
      requirements.file,
      "git.topic_worktree",
      "must be a non-empty path",
    );
  }
  const target = resolve(root, topic);
  return (await isDirectory(target)) ? target : root;
}
