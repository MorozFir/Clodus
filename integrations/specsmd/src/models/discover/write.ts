// EN: Writers of the project and personal files for model discovery (comments and other keys preserved).
// RU: Запись файлов проекта и персональных настроек для обнаружения моделей (комментарии и прочие ключи сохраняются).
import { lstat, readFile } from "node:fs/promises";
import { dirname } from "node:path";
import { Document, isMap, isScalar, parseDocument } from "yaml";
import { withLock, writeAtomic } from "../../shared/fs-atomic.js";
import { ModelConfigError } from "../config/errors.js";
import { LOCAL_SCHEMA, validatePersonalSettings } from "../config/personal.js";
import { PROJECT_SCHEMA, validateProjectRules } from "../config/project.js";
import {
  EFFORTS,
  FREE_TIER,
  TIERS,
  type ClientTier,
  type Effort,
} from "../config/scales.js";
import type {
  ClientProfile,
  EffortMap,
  LoaderOptions,
  ModelProvenance,
  TierCandidates,
} from "../config/types.js";
import { probeValue } from "./probe.js";
import type { CandidateSet, ProbeResult } from "./types.js";

// EN: A tier without candidates is written as `unsupported: true` with no models list (a fresh object per tier).
// RU: Уровень без кандидатов записывается как `unsupported: true` без списка моделей (новый объект на каждый уровень).
const unsupportedTier = (): TierCandidates =>
  ({ unsupported: true }) as unknown as TierCandidates;

const plain = (document: Document): Record<string, unknown> =>
  document.toJS() as Record<string, unknown>;

const byCode = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

// EN: Current text of the file, `null` when it does not exist; a symbolic link is refused.
// RU: Текущий текст файла, `null` если файла нет; символическая ссылка отвергается.
async function readTarget(file: string): Promise<string | null> {
  try {
    if ((await lstat(file)).isSymbolicLink()) {
      throw new ModelConfigError(file, [
        { path: "", message: "must not be a symbolic link" },
      ]);
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }
    throw error;
  }
  return readFile(file, "utf8");
}

// EN: Document of the file text (core schema) whose root is a mapping; a new file starts with its schema key.
// RU: Документ из текста файла (базовая схема) с корнем-отображением; новый файл начинается с ключа схемы.
function openDocument(
  file: string,
  text: string | null,
  schema: string,
): Document {
  const document = parseDocument(text ?? "", {
    schema: "core",
    uniqueKeys: true,
  });
  const problem = document.errors[0];
  if (problem !== undefined) {
    throw new ModelConfigError(
      file,
      [{ path: "", message: `yaml: ${problem.code}` }],
      {
        cause: problem,
        line: problem.linePos?.[0].line ?? 1,
        column: problem.linePos?.[0].col ?? 1,
      },
    );
  }
  if (document.contents === null || isEmptyScalar(document.contents)) {
    // EN: A missing or comment-only file starts with its schema key; comments stay.
    // RU: Отсутствующий файл или файл только с комментариями начинается с ключа схемы; комментарии сохраняются.
    const seeded = document.createNode({ schema });
    seeded.commentBefore = document.commentBefore ?? null;
    document.commentBefore = null;
    document.contents = seeded as unknown as typeof document.contents;
  }
  if (!isMap(document.contents)) {
    throw new ModelConfigError(file, [
      { path: "", message: "the document must be a mapping" },
    ]);
  }
  return document;
}

const isEmptyScalar = (node: unknown): boolean =>
  isScalar(node) && node.value === null && node.source === "";

const STRINGIFY = { flowCollectionPadding: false, lineWidth: 0 } as const;

// EN: Block text of a value with every line indented by `indent` spaces, without a trailing newline.
// RU: Блочный текст значения с отступом каждой строки на `indent` пробелов, без завершающего перевода строки.
function indented(value: unknown, indent: number): string {
  const text = new Document(value, { schema: "core" }).toString(STRINGIFY);
  const pad = " ".repeat(indent);
  return text
    .trimEnd()
    .split("\n")
    .map((line) => `${pad}${line}`)
    .join("\n");
}

// EN: Offset of the start of the line that holds `offset`.
// RU: Смещение начала строки, содержащей `offset`.
const lineStart = (text: string, offset: number): number =>
  text.lastIndexOf("\n", offset - 1) + 1;

// EN: End of a node without the line breaks that follow its content.
// RU: Конец узла без переводов строки, следующих за его содержимым.
function contentEnd(text: string, end: number): number {
  let result = end;
  while (result > 0 && /\s/.test(text.charAt(result - 1))) {
    result -= 1;
  }
  return result;
}

// EN: New text of the project file where only the `clients.<client>` entry changed and every other byte is kept;
// EN: `null` when the file layout (flow style, no `clients` mapping) needs the whole document to be rewritten.
// RU: Новый текст файла проекта, где изменена только запись `clients.<client>`, а остальные байты сохранены;
// RU: `null`, если раскладка файла (потоковый стиль, нет отображения `clients`) требует переписать весь документ.
function spliceClient(
  text: string,
  document: Document,
  client: string,
  profile: ClientProfile,
): string | null {
  const clients = document.get("clients", true);
  const first = isMap(clients) ? clients.items[0] : undefined;
  const firstKey = first?.key;
  if (
    !isMap(clients) ||
    clients.flow === true ||
    clients.range == null ||
    !isScalar(firstKey) ||
    firstKey.range == null
  ) {
    return null;
  }
  const column = firstKey.range[0] - lineStart(text, firstKey.range[0]);
  const pair = clients.items.find(
    (item) => isScalar(item.key) && item.key.value === client,
  );
  if (pair === undefined) {
    const end = contentEnd(text, clients.range[1]);
    return `${text.slice(0, end)}\n${indented({ [client]: profile }, column)}${text.slice(end)}`;
  }
  const value = pair.value;
  if (!isMap(value) || value.flow === true || value.range == null) {
    return null;
  }
  const start = lineStart(text, value.range[0]);
  if (
    pair.key !== null &&
    isScalar(pair.key) &&
    pair.key.range != null &&
    lineStart(text, pair.key.range[0]) === start
  ) {
    return null;
  }
  const indent = value.range[0] - start;
  const end = contentEnd(text, value.range[1]);
  return `${text.slice(0, start)}${indented(profile, indent)}${text.slice(end)}`;
}

// EN: Parses the new text again, validates it and replaces the file atomically.
// RU: Заново разбирает новый текст, проверяет его и атомарно заменяет файл.
async function commit(
  file: string,
  text: string,
  validate: (value: unknown) => unknown,
): Promise<void> {
  const document = parseDocument(text, { schema: "core", uniqueKeys: true });
  const problem = document.errors[0];
  if (problem !== undefined) {
    throw new ModelConfigError(
      file,
      [{ path: "", message: `yaml: ${problem.code}` }],
      { cause: problem },
    );
  }
  validate(document.toJS());
  await writeAtomic(file, text);
}

interface PersonalUpdate {
  candidates: readonly string[];
  available: readonly string[];
  unavailable: readonly string[];
}

interface PersonalLists {
  available_models: string[];
  unavailable_models: string[];
}

// EN: The read-modify-write below runs under the shared lock of the directory, so overlapping runs apply one by one.
// RU: Чтение-изменение-запись ниже выполняются под общей блокировкой каталога, поэтому пересекающиеся запуски применяются по очереди.

/**
 * EN: Replaces `clients.<client>` of the project file by the profile.
 * RU: Заменяет `clients.<client>` файла проекта профилем.
 */
export function writeProjectDiscovery(
  file: string,
  client: string,
  profile: ClientProfile,
  options: LoaderOptions,
): Promise<void> {
  return withLock(dirname(file), () =>
    replaceClient(file, client, profile, options),
  );
}

async function replaceClient(
  file: string,
  client: string,
  profile: ClientProfile,
  options: LoaderOptions,
): Promise<void> {
  const original = await readTarget(file);
  const document = openDocument(file, original, PROJECT_SCHEMA);
  const spliced =
    original === null
      ? null
      : spliceClient(original, document, client, profile);
  let text = spliced;
  if (text === null) {
    const clients = document.get("clients", true);
    const empty =
      clients === undefined ||
      clients === null ||
      (isScalar(clients) && clients.value === null);
    if (!empty && !isMap(clients)) {
      throw new ModelConfigError(file, [
        { path: "clients", message: "must be a mapping" },
      ]);
    }
    if (empty) {
      document.set("clients", document.createNode({}));
    }
    document.setIn(["clients", client], document.createNode(profile));
    text = document.toString(STRINGIFY);
  }
  await commit(file, text, (value) =>
    validateProjectRules(value, file, options),
  );
}

/**
 * EN: Updates `available_models` and `unavailable_models` of the personal file for the candidate set.
 * RU: Обновляет `available_models` и `unavailable_models` персонального файла для набора кандидатов.
 */
export function writePersonalAvailability(
  file: string,
  update: PersonalUpdate,
  options: LoaderOptions,
): Promise<PersonalLists> {
  return withLock(dirname(file), () =>
    mergeAvailability(file, update, options),
  );
}

async function mergeAvailability(
  file: string,
  update: PersonalUpdate,
  options: LoaderOptions,
): Promise<PersonalLists> {
  const document = openDocument(file, await readTarget(file), LOCAL_SCHEMA);
  const known = new Set(update.candidates);
  const oldList = (key: string): string[] => {
    const value: unknown = plain(document)[key];
    return Array.isArray(value)
      ? value.filter((item): item is string => typeof item === "string")
      : [];
  };
  const merged = (key: string, added: readonly string[]): string[] =>
    [
      ...new Set([...oldList(key).filter((id) => !known.has(id)), ...added]),
    ].sort(byCode);
  const available = merged("available_models", update.available);
  const unavailable = merged("unavailable_models", update.unavailable);
  // EN: An empty list on top of "no list" would hide the models of every other client, so the key stays untouched.
  // RU: Пустой список поверх отсутствия списка скрыл бы модели всех прочих клиентов, поэтому ключ не меняется.
  const hadList = Array.isArray(plain(document)["available_models"]);
  if (available.length > 0 || hadList) {
    document.set("available_models", document.createNode(available));
  }
  document.set("unavailable_models", document.createNode(unavailable));
  await commit(file, document.toString(STRINGIFY), (value) =>
    validatePersonalSettings(value, file, options),
  );
  return { available_models: available, unavailable_models: unavailable };
}

/**
 * EN: Builds the profile of a client from candidates and optional probe results.
 * RU: Строит профиль клиента из кандидатов и необязательных результатов проверки.
 */
export function buildClientProfile(
  candidates: CandidateSet,
  probes: ReadonlyMap<string, ProbeResult> | null,
  discoveredAt: string,
): ClientProfile {
  const tiers: Partial<Record<ClientTier, TierCandidates>> = {};
  const free = candidates.candidates.filter((item) =>
    item.tiers.includes(FREE_TIER),
  );
  if (free.length > 0) {
    tiers[FREE_TIER] = { models: free.map((item) => item.id) };
  }
  for (const tier of free.length > 0 ? [] : TIERS) {
    const models = candidates.candidates
      .filter((item) => item.tiers.includes(tier))
      .map((item) => item.id);
    tiers[tier] = models.length > 0 ? { models } : unsupportedTier();
  }
  const levels = new Set<Effort>(
    candidates.candidates.flatMap((item) => item.effort),
  );
  const effort: EffortMap | undefined =
    candidates.effortMap ??
    (levels.size === 0
      ? undefined
      : Object.fromEntries(
          EFFORTS.filter((level) => levels.has(level)).map((level) => [
            level,
            level,
          ]),
        ));
  const models = Object.fromEntries(
    candidates.candidates.map((item): [string, ModelProvenance] => {
      const probe = probes?.get(item.id);
      return [
        item.id,
        {
          source: item.source,
          probe: probe === undefined ? "skipped" : probeValue(probe),
          ...(item.effort.length > 0 ? { effort: item.effort } : {}),
        },
      ];
    }),
  );
  return {
    discovered_at: discoveredAt,
    tiers,
    ...(effort === undefined ? {} : { effort }),
    models,
  };
}
