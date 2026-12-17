// EN: Candidate sources of model discovery: the client list command and the confirmed candidate file.
// RU: Источники кандидатов обнаружения моделей: команда списка клиента и подтвержденный файл кандидатов.
import { ExecError, ExecTimeoutError } from "../../shared/errors.js";
import { exec } from "../../shared/exec.js";
import { ModelsInputError } from "../cli/errors.js";
import {
  allowedMessage,
  at,
  atIndex,
  checkModelId,
  checkTier,
  FORBIDDEN_KEYS,
  isRecord,
  readYaml,
  rejectUnknown,
  scanForbiddenKeys,
  type Issues,
} from "../config/check.js";
import { ModelConfigError } from "../config/errors.js";
import { EFFORTS, isEffort, type Effort, type Tier } from "../config/scales.js";
import type { EffortMap } from "../config/types.js";
import type { Candidate, CandidateSet } from "./types.js";

export const CANDIDATES_SCHEMA = "aidlc-models-candidates/v1";
export const LIST_TIMEOUT_MS = 20_000;

const FILE_SOURCES: readonly Candidate["source"][] = ["docs", "manual"];
const HTTP_URL = /^https?:\/\/\S+$/i;

// EN: Replaces control characters of untrusted text by `?`.
// RU: Заменяет управляющие символы недоверенного текста на `?`.
const printable = (text: string): string =>
  Array.from(text, (char) => {
    const code = char.codePointAt(0) ?? 0;
    return code < 0x20 || code === 0x7f ? "?" : char;
  }).join("");

// EN: One validated entry before it is merged by id.
// RU: Одна проверенная запись до объединения по идентификатору.
type Entry = Candidate;

// EN: Merges an entry into the candidates by id (D4): a repeated tier is a duplicate, a new tier is added.
// RU: Объединяет запись с кандидатами по идентификатору (D4): повторный уровень - дубликат, новый уровень добавляется.
function addEntry(
  found: Map<string, Candidate>,
  entry: Entry,
  notes: string[],
): void {
  const previous = found.get(entry.id);
  if (previous === undefined) {
    found.set(entry.id, entry);
    return;
  }
  const fresh = entry.tiers.filter((tier) => !previous.tiers.includes(tier));
  if (fresh.length === 0) {
    notes.push(`duplicate: ${entry.id}`);
  }
  found.set(entry.id, {
    ...previous,
    tiers: [...previous.tiers, ...fresh],
    effort: [...new Set([...previous.effort, ...entry.effort])],
    ...(previous.doc_url === undefined && entry.doc_url !== undefined
      ? { doc_url: entry.doc_url }
      : {}),
  });
}

const unique = <T>(items: readonly T[]): T[] => [...new Set(items)];

// EN: Tier list of an entry: one tier or a list of tiers.
// RU: Список уровней записи: один уровень или список уровней.
function readTiers(value: unknown, path: string, issues: Issues): Tier[] {
  const items: unknown[] = Array.isArray(value) ? value : [value];
  if (Array.isArray(value) && value.length === 0) {
    issues.push({
      path,
      message: allowedMessage(["fast", "standard", "deep"]),
    });
  }
  const tiers: Tier[] = [];
  items.forEach((item, index) => {
    const itemPath = Array.isArray(value) ? atIndex(path, index) : path;
    if (checkTier(item, itemPath, issues)) {
      tiers.push(item);
    }
  });
  return unique(tiers);
}

function readEffort(value: unknown, path: string, issues: Issues): Effort[] {
  if (!Array.isArray(value)) {
    issues.push({ path, message: allowedMessage(EFFORTS) });
    return [];
  }
  const levels: Effort[] = [];
  value.forEach((item: unknown, index) => {
    if (isEffort(item)) {
      levels.push(item);
    } else {
      issues.push({
        path: atIndex(path, index),
        message: allowedMessage(EFFORTS),
      });
    }
  });
  return unique(levels);
}

function readEffortMap(value: unknown, issues: Issues): EffortMap | undefined {
  if (!isRecord(value)) {
    issues.push({ path: "effort", message: "must be a mapping" });
    return undefined;
  }
  rejectUnknown(value, EFFORTS, "effort", issues);
  const map: Partial<Record<Effort, string>> = {};
  for (const level of EFFORTS) {
    const text = value[level];
    if (text === undefined) {
      continue;
    }
    if (typeof text === "string" && text !== "") {
      map[level] = text;
    } else {
      issues.push({
        path: at("effort", level),
        message: "must be a non-empty string",
      });
    }
  }
  return map;
}

// EN: Checks a model id and rejects ids starting with `-`, which a client would read as a command option,
// EN: and the reserved keys `__proto__`, `constructor` and `prototype`, which must never become object keys.
// RU: Проверяет идентификатор модели и отклоняет идентификаторы, начинающиеся с `-`, которые клиент прочел бы как опцию команды,
// RU: и зарезервированные ключи `__proto__`, `constructor` и `prototype`, которые не должны становиться ключами объектов.
function checkCandidateId(id: unknown, path: string, issues: Issues): boolean {
  if (!checkModelId(id, path, issues)) {
    return false;
  }
  if (typeof id === "string" && id.startsWith("-")) {
    issues.push({ path, message: `model id "${id}" must not start with "-"` });
    return false;
  }
  if (typeof id === "string" && FORBIDDEN_KEYS.has(id)) {
    issues.push({ path, message: `model id "${id}" is a reserved key` });
    return false;
  }
  return true;
}

function readFileEntry(
  value: unknown,
  path: string,
  issues: Issues,
): Entry | null {
  if (!isRecord(value)) {
    issues.push({ path, message: "must be a mapping" });
    return null;
  }
  const before = issues.length;
  rejectUnknown(
    value,
    ["id", "tier", "effort", "doc_url", "source"],
    path,
    issues,
  );
  const id = value["id"];
  checkCandidateId(id, at(path, "id"), issues);
  const tiers = readTiers(value["tier"], at(path, "tier"), issues);
  const effort =
    value["effort"] === undefined
      ? []
      : readEffort(value["effort"], at(path, "effort"), issues);
  const docUrl = value["doc_url"];
  if (
    docUrl !== undefined &&
    !(typeof docUrl === "string" && HTTP_URL.test(docUrl))
  ) {
    issues.push({
      path: at(path, "doc_url"),
      message: "must be an http or https URL",
    });
  }
  const source = value["source"] ?? "docs";
  if (
    typeof source !== "string" ||
    !FILE_SOURCES.some((item) => item === source)
  ) {
    issues.push({
      path: at(path, "source"),
      message: allowedMessage(FILE_SOURCES),
    });
  }
  if (issues.length > before) {
    return null;
  }
  return {
    id: id as string,
    tiers,
    effort,
    source: source as Candidate["source"],
    ...(typeof docUrl === "string" ? { doc_url: docUrl } : {}),
  };
}

/**
 * EN: Reads and validates a candidate file (YAML or JSON) for the client.
 * RU: Читает и проверяет файл кандидатов (YAML или JSON) для клиента.
 */
export function parseCandidateFile(path: string, client: string): CandidateSet {
  const parsed = readYaml(path);
  if (parsed === undefined) {
    throw new ModelConfigError(path, [
      { path: "", message: "candidate file not found" },
    ]);
  }
  const value = parsed.value;
  const issues: Issues = [];
  scanForbiddenKeys(value, "", issues);
  if (!isRecord(value)) {
    issues.push({ path: "", message: "the document must be a mapping" });
    throw new ModelConfigError(path, issues);
  }
  rejectUnknown(value, ["schema", "client", "effort", "models"], "", issues);
  if (value["schema"] !== CANDIDATES_SCHEMA) {
    issues.push({ path: "schema", message: `must be ${CANDIDATES_SCHEMA}` });
  }
  if ("client" in value && value["client"] !== client) {
    issues.push({
      path: "client",
      message: `must equal the client of the command (${client})`,
    });
  }
  const effortMap =
    "effort" in value ? readEffortMap(value["effort"], issues) : undefined;
  const found = new Map<string, Candidate>();
  const notes: string[] = [];
  const models = value["models"];
  if (Array.isArray(models)) {
    models.forEach((item: unknown, index) => {
      const entry = readFileEntry(item, atIndex("models", index), issues);
      if (entry !== null) {
        addEntry(found, entry, notes);
      }
    });
  } else {
    issues.push({ path: "models", message: "must be a list of models" });
  }
  if (issues.length > 0) {
    throw new ModelConfigError(path, issues);
  }
  return {
    candidates: [...found.values()],
    ...(effortMap === undefined || Object.keys(effortMap).length === 0
      ? {}
      : { effortMap }),
    notes,
  };
}

function readListEntry(
  value: unknown,
  path: string,
  issues: Issues,
): Entry | null {
  const before = issues.length;
  let id: unknown = value;
  let tiers: Tier[] = [];
  let effort: Effort[] = [];
  if (isRecord(value)) {
    rejectUnknown(value, ["id", "tier", "effort"], path, issues);
    id = value["id"];
    if (value["tier"] !== undefined) {
      tiers = readTiers(value["tier"], at(path, "tier"), issues);
    }
    if (value["effort"] !== undefined) {
      effort = readEffort(value["effort"], at(path, "effort"), issues);
    }
    checkCandidateId(id, at(path, "id"), issues);
  } else {
    checkCandidateId(id, path, issues);
  }
  if (issues.length > before) {
    return null;
  }
  return { id: id as string, tiers, effort, source: "list" };
}

function listFailure(issues: Issues): ModelsInputError {
  const lines = issues.map((issue) =>
    issue.path === "" ? issue.message : `${issue.path}: ${issue.message}`,
  );
  return new ModelsInputError(
    `invalid list command output\n  ${lines.map(printable).join("\n  ")}`,
  );
}

/**
 * EN: Parses the output of a list command: a JSON array or one id per line.
 * RU: Разбирает вывод команды списка: JSON-массив или один идентификатор на строку.
 */
export function parseListOutput(stdout: string): CandidateSet {
  const text = stdout.trim();
  const issues: Issues = [];
  const entries: Entry[] = [];
  if (text.startsWith("[")) {
    let items: unknown;
    try {
      items = JSON.parse(text);
    } catch (error) {
      throw new ModelsInputError("list command output is not valid JSON", {
        cause: error,
      });
    }
    if (!Array.isArray(items)) {
      throw new ModelsInputError("list command output must be a JSON array");
    }
    items.forEach((item: unknown, index) => {
      const entry = readListEntry(item, atIndex("", index), issues);
      if (entry !== null) {
        entries.push(entry);
      }
    });
  } else {
    text.split(/\r?\n/).forEach((raw, index) => {
      const line = raw.trim();
      if (line === "" || line.startsWith("#")) {
        return;
      }
      const entry = readListEntry(line, `line ${String(index + 1)}`, issues);
      if (entry !== null) {
        entries.push(entry);
      }
    });
  }
  if (issues.length > 0) {
    throw listFailure(issues);
  }
  const found = new Map<string, Candidate>();
  const notes: string[] = [];
  for (const entry of entries) {
    addEntry(found, entry, notes);
  }
  return { candidates: [...found.values()], notes };
}

/**
 * EN: Runs the list command (argument array, 20 s timeout) and parses its output.
 * RU: Запускает команду списка (массив аргументов, тайм-аут 20 с) и разбирает ее вывод.
 */
export async function listCandidates(
  command: readonly string[],
  cwd: string,
): Promise<CandidateSet> {
  const shown = command.join(" ");
  let result: Awaited<ReturnType<typeof exec>>;
  try {
    result = await exec(command, { cwd, timeoutMs: LIST_TIMEOUT_MS });
  } catch (error) {
    if (error instanceof ExecTimeoutError) {
      throw new ModelsInputError(
        `list command timed out after ${String(LIST_TIMEOUT_MS)} ms: ${shown}`,
        { cause: error },
      );
    }
    if (error instanceof ExecError) {
      throw new ModelsInputError(`list command cannot run: ${shown}`, {
        cause: error,
      });
    }
    throw error;
  }
  if (result.status !== 0) {
    throw new ModelsInputError(
      `list command failed (${String(result.status ?? result.signal)}): ${shown}`,
    );
  }
  const stdout = result.stdout;
  return parseListOutput(stdout);
}

/**
 * EN: Combines listed models with the tiers and effort of a candidate file.
 * RU: Объединяет перечисленные модели с уровнями и усилием из файла кандидатов.
 */
export function mergeCandidates(
  listed: CandidateSet | null,
  file: CandidateSet | null,
): CandidateSet {
  if (listed === null) {
    return file ?? { candidates: [], notes: [] };
  }
  const fromFile = new Map(file?.candidates.map((item) => [item.id, item]));
  const listedIds = new Set(listed.candidates.map((item) => item.id));
  const notes = [...listed.notes, ...(file?.notes ?? [])];
  for (const id of fromFile.keys()) {
    if (!listedIds.has(id)) {
      notes.push(`not listed: ${id}`);
    }
  }
  const candidates = listed.candidates.map((item): Candidate => {
    const extra = fromFile.get(item.id);
    return {
      ...item,
      tiers:
        extra !== undefined && extra.tiers.length > 0
          ? extra.tiers
          : item.tiers,
      effort:
        extra !== undefined && extra.effort.length > 0
          ? extra.effort
          : item.effort,
      ...(extra?.doc_url === undefined ? {} : { doc_url: extra.doc_url }),
    };
  });
  for (const item of candidates) {
    if (item.tiers.length === 0) {
      notes.push(`untiered: ${item.id}`);
    }
  }
  return {
    candidates,
    ...(file?.effortMap === undefined ? {} : { effortMap: file.effortMap }),
    notes,
  };
}
