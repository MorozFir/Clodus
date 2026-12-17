// EN: Guard of the autonomy level files: a session does not change the `autonomy:` key of
// EN: `memory-bank/intents/<id>/requirements.md` or `default_level` of `memory-bank/autonomy.yaml`. The developer changes
// EN: them from the terminal. Applies with or without an active bolt, in any work tree. A hook-level guard only: the main
// EN: session and the developer share one process identity.
// RU: Защита файлов уровня автономности: сессия не меняет ключ `autonomy:` в
// RU: `memory-bank/intents/<id>/requirements.md` и `default_level` в `memory-bank/autonomy.yaml`. Разработчик меняет их из
// RU: терминала. Действует при активном болте и без него, в любом рабочем дереве. Защита только на уровне хука: основная
// RU: сессия и разработчик имеют одну идентичность процесса.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseDocument } from "yaml";
import { FrontmatterDocument } from "../shared/frontmatter.js";
import { canonicalPath } from "./mcp-controls.js";
import { ALLOW, deny, type Decision } from "./types.js";

export type LevelFile = "project" | "intent";

const PROJECT_PATH = /\/memory-bank\/autonomy\.yaml$/;
const INTENT_PATH = /\/memory-bank\/intents\/[^/]+\/requirements\.md$/;
// EN: Directories that hold level files.  RU: Каталоги, содержащие файлы уровня.
const HOLDER_PATH = /\/memory-bank(?:\/intents(?:\/[^/]+)?)?$/;

const absoluteOf = (cwd: string, path: string): string =>
  path.startsWith("/") ? path : `${cwd}/${path}`;

const spellings = (absolute: string): string[] => [
  resolve(absolute),
  canonicalPath(absolute),
];

/**
 * EN: Which level file `path` names, directly or through a symbolic link; `null` for any other file.
 * RU: Какой файл уровня называет `path`, напрямую или через символическую ссылку; `null` для любого другого файла.
 */
export function levelFileOf(cwd: string, path: string): LevelFile | null {
  for (const spelling of spellings(absoluteOf(cwd, path))) {
    if (PROJECT_PATH.test(spelling)) return "project";
    if (INTENT_PATH.test(spelling)) return "intent";
  }
  return null;
}

/**
 * EN: True when `path` is a directory that holds level files, so removing or moving it removes them.
 * RU: True, если `path` - каталог с файлами уровня, так что его удаление или перемещение удаляет их.
 */
export function holdsLevelFiles(cwd: string, path: string): boolean {
  return spellings(absoluteOf(cwd, path)).some((spelling) =>
    HOLDER_PATH.test(spelling),
  );
}

export function levelDenial(path: string, why: string): Decision {
  return deny(
    `${path}: ${why}; only the developer changes the autonomy level, from the terminal: ! aidlc-run autonomy set (--intent <id> | --project) --level <level> --set-by <name>`,
  );
}

// EN: Level written in the text of a level file; throws when the text cannot be parsed.
// RU: Уровень, записанный в тексте файла уровня; бросает ошибку, если текст нельзя разобрать.
function levelIn(kind: LevelFile, text: string): string {
  if (kind === "intent") {
    const document = FrontmatterDocument.parse(text, { allowMissing: true });
    return JSON.stringify(
      document.has("autonomy") ? document.get("autonomy") : null,
    );
  }
  const document = parseDocument(text, { uniqueKeys: true });
  const [problem] = document.errors;
  if (problem !== undefined) throw problem;
  const data: unknown = document.toJS();
  const level =
    typeof data === "object" && data !== null
      ? (data as Record<string, unknown>)["default_level"]
      : null;
  return JSON.stringify(level ?? null);
}

interface Replacement {
  readonly old_string?: unknown;
  readonly new_string?: unknown;
  readonly replace_all?: unknown;
}

// EN: Text after an Edit replacement; `null` when it cannot be computed.
// RU: Текст после замены Edit; `null`, если его нельзя вычислить.
function replaced(text: string | null, edit: Replacement): string | null {
  const { old_string: from, new_string: to } = edit;
  if (typeof from !== "string" || typeof to !== "string") return null;
  if (from === "") return text === null || text === "" ? to : null;
  if (text === null || !text.includes(from)) return null;
  return edit.replace_all === true
    ? text.split(from).join(to)
    : text.replace(from, () => to);
}

function contentAfter(
  toolName: string,
  input: Readonly<Record<string, unknown>>,
  before: string | null,
): string | null {
  if (toolName === "Write") {
    const content = input["content"];
    return typeof content === "string" ? content : null;
  }
  if (toolName === "Edit") return replaced(before, input);
  const edits = input["edits"];
  if (toolName !== "MultiEdit" || !Array.isArray(edits)) return null;
  let text = before;
  for (const edit of edits as Replacement[]) {
    text = replaced(text, edit);
    if (text === null) return null;
  }
  return text;
}

/**
 * EN: Decision on a native write tool call: denied when it changes the level of a level file, or when the result cannot
 * EN: be computed or parsed.
 * RU: Решение по вызову нативного инструмента записи: запрет, если он меняет уровень в файле уровня или результат нельзя
 * RU: вычислить или разобрать.
 */
export function checkLevelWrite(
  toolName: string,
  input: Readonly<Record<string, unknown>>,
  cwd: string,
): Decision {
  const path = input["file_path"] ?? input["notebook_path"];
  if (typeof path !== "string" || path === "") return ALLOW;
  const kind = levelFileOf(cwd, path);
  if (kind === null) return ALLOW;
  const absolute = absoluteOf(cwd, path);
  const before = existsSync(absolute) ? readFileSync(absolute, "utf8") : null;
  const after = contentAfter(toolName, input, before);
  if (after === null) {
    return levelDenial(path, "the content after the call cannot be computed");
  }
  try {
    return levelIn(kind, before ?? "") === levelIn(kind, after)
      ? ALLOW
      : levelDenial(path, "the call changes the autonomy level");
  } catch (error) {
    return levelDenial(
      path,
      `the autonomy level cannot be read (${error instanceof Error ? error.message : String(error)})`,
    );
  }
}
