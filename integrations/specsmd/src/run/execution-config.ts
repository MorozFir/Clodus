// EN: Reader of `memory-bank/execution.yaml`, of the intent setting `execution.backend` and of the personal `executor`.
// RU: Чтение `memory-bank/execution.yaml`, настройки намерения `execution.backend` и персонального `executor`.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "yaml";
import { loadLayers } from "../models/cli/context.js";
import { readFrontmatter } from "../shared/frontmatter.js";
import {
  overlaySettings,
  readPersonalSettings,
} from "../shared/settings-overlay.js";
import {
  BACKENDS,
  RunConfigError,
  type BackendSetting,
  type OrcaRequirement,
} from "./types.js";

// EN: Repository-relative path of the execution settings.
// RU: Путь настроек выполнения относительно корня репозитория.
export const EXECUTION_FILE = "memory-bank/execution.yaml";

// EN: Schema id of `memory-bank/execution.yaml`.
// RU: Идентификатор схемы `memory-bank/execution.yaml`.
export const EXECUTION_SCHEMA = "aidlc-execution/v1";

export interface ExecutionConfig {
  readonly backend: BackendSetting;
  readonly cost: { readonly warn_usd_per_bolt: number };
  readonly max_parallel_bolts: number;
  readonly verifiers_per_bolt: number;
  readonly max_parallel_refuters: number;
  readonly min_free_memory_mb: number;
  readonly tests: {
    readonly max_parallel_runs: number;
    readonly max_workers: number;
  };
  readonly orca_required: Readonly<Record<string, readonly OrcaRequirement[]>>;
  readonly accept_coordinator_prompts: boolean;
  readonly subagent_resume: boolean;
  readonly audit_log: "on" | "off";
}

// EN: Values of a backend setting.
// RU: Значения настройки бэкенда.
export const BACKEND_SETTINGS: readonly BackendSetting[] = [
  "auto",
  ...BACKENDS,
];

// EN: Values of `orca_required`.
// RU: Значения `orca_required`.
export const ORCA_REQUIREMENTS: readonly OrcaRequirement[] = [
  "visible-terminal",
  "survive-restart",
];

type Json = Record<string, unknown>;

const isRecord = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// EN: Reads one key: returns the value or the problem text.
// RU: Читает один ключ: возвращает значение или текст проблемы.
type KeyReader = (value: unknown) => { value: unknown } | { problem: string };

const integerAtLeast =
  (minimum: number): KeyReader =>
  (value) =>
    typeof value === "number" && Number.isInteger(value) && value >= minimum
      ? { value }
      : { problem: `must be an integer >= ${String(minimum)}` };

const backendSetting: KeyReader = (value) =>
  typeof value === "string" &&
  (BACKEND_SETTINGS as readonly string[]).includes(value)
    ? { value }
    : { problem: `must be one of ${BACKEND_SETTINGS.join("|")}` };

const booleanValue: KeyReader = (value) =>
  typeof value === "boolean" ? { value } : { problem: "must be true or false" };

// EN: The single key table of `memory-bank/execution.yaml`: dotted key, default value and reader. `orca_required` is a
// EN: mapping read separately; `schema` is checked separately.
// RU: Единственная таблица ключей `memory-bank/execution.yaml`: ключ через точку, значение по умолчанию и чтение.
// RU: `orca_required` - отображение, читается отдельно; `schema` проверяется отдельно.
const KEYS: readonly {
  readonly key: string;
  readonly fallback: unknown;
  readonly read: KeyReader;
}[] = [
  {
    key: "cost.warn_usd_per_bolt",
    fallback: 20,
    read: (value) =>
      typeof value === "number" && Number.isFinite(value) && value >= 0
        ? { value }
        : { problem: "must be a finite nonnegative number" },
  },
  { key: "backend", fallback: "auto", read: backendSetting },
  { key: "max_parallel_bolts", fallback: 5, read: integerAtLeast(1) },
  { key: "verifiers_per_bolt", fallback: 3, read: integerAtLeast(1) },
  { key: "max_parallel_refuters", fallback: 4, read: integerAtLeast(1) },
  { key: "min_free_memory_mb", fallback: 1024, read: integerAtLeast(0) },
  { key: "tests.max_parallel_runs", fallback: 1, read: integerAtLeast(1) },
  { key: "tests.max_workers", fallback: 2, read: integerAtLeast(1) },
  { key: "accept_coordinator_prompts", fallback: false, read: booleanValue },
  { key: "subagent_resume", fallback: true, read: booleanValue },
  {
    key: "audit_log",
    fallback: "on",
    read: (value) =>
      value === "on" || value === "off"
        ? { value }
        : { problem: "must be on or off" },
  },
];

const SECTIONS = ["tests", "cost"] as const;
const OTHER_KEYS = ["schema", "orca_required"] as const;

function fail(path: string, key: string, problem: string): never {
  throw new RunConfigError(`${path}: key ${key} ${problem}`);
}

function readOrcaRequired(
  path: string,
  value: unknown,
): Record<string, readonly OrcaRequirement[]> {
  if (value === undefined || value === null) {
    return {};
  }
  if (!isRecord(value)) {
    return fail(path, "orca_required", "must be a mapping of bolt id to list");
  }
  const result: Record<string, readonly OrcaRequirement[]> = {};
  for (const [bolt, list] of Object.entries(value)) {
    if (
      !Array.isArray(list) ||
      !list.every(
        (item): item is OrcaRequirement =>
          typeof item === "string" &&
          (ORCA_REQUIREMENTS as readonly string[]).includes(item),
      )
    ) {
      return fail(
        path,
        `orca_required.${bolt}`,
        `must be a list of ${ORCA_REQUIREMENTS.join("|")}`,
      );
    }
    result[bolt] = list;
  }
  return result;
}

// EN: Execution settings with the dotted keys the file sets itself; every other key holds its default.
// RU: Настройки выполнения с ключами через точку, которые задает сам файл; остальные ключи имеют значения по умолчанию.
export interface ExecutionSettings {
  readonly config: ExecutionConfig;
  readonly given: ReadonlySet<string>;
}

function parseExecution(path: string, raw: unknown): ExecutionSettings {
  const document: Json = raw === null || raw === undefined ? {} : (raw as Json);
  if (!isRecord(document)) {
    return fail(path, "(document)", "must be a mapping");
  }
  if (
    document["schema"] !== undefined &&
    document["schema"] !== EXECUTION_SCHEMA
  ) {
    fail(path, "schema", `must be ${EXECUTION_SCHEMA}`);
  }
  const known = new Set<string>([
    ...OTHER_KEYS,
    ...KEYS.map(({ key }) => key.split(".")[0] ?? key),
  ]);
  for (const key of Object.keys(document)) {
    if (!known.has(key)) {
      fail(path, key, "is unknown");
    }
  }
  for (const section of SECTIONS) {
    const inner = document[section];
    if (inner === undefined || inner === null) {
      continue;
    }
    if (!isRecord(inner)) {
      fail(path, section, "must be a mapping");
    }
    const allowed = KEYS.filter(({ key }) => key.startsWith(`${section}.`)).map(
      ({ key }) => key.slice(section.length + 1),
    );
    for (const key of Object.keys(inner)) {
      if (!allowed.includes(key)) {
        fail(path, `${section}.${key}`, "is unknown");
      }
    }
  }
  const values: Json = {};
  const explicit = new Set<string>();
  for (const { key, fallback, read } of KEYS) {
    const [head, tail] = key.split(".") as [string, string | undefined];
    const container = tail === undefined ? document : document[head];
    const name = tail ?? head;
    const given = isRecord(container) ? container[name] : undefined;
    if (given === undefined) {
      values[key] = fallback;
      continue;
    }
    const outcome = read(given);
    if ("problem" in outcome) {
      fail(path, key, outcome.problem);
    }
    values[key] = outcome.value;
    explicit.add(key);
  }
  const config: ExecutionConfig = {
    backend: values["backend"] as BackendSetting,
    cost: { warn_usd_per_bolt: values["cost.warn_usd_per_bolt"] as number },
    max_parallel_bolts: values["max_parallel_bolts"] as number,
    verifiers_per_bolt: values["verifiers_per_bolt"] as number,
    max_parallel_refuters: values["max_parallel_refuters"] as number,
    min_free_memory_mb: values["min_free_memory_mb"] as number,
    tests: {
      max_parallel_runs: values["tests.max_parallel_runs"] as number,
      max_workers: values["tests.max_workers"] as number,
    },
    orca_required: readOrcaRequired(path, document["orca_required"]),
    accept_coordinator_prompts: values["accept_coordinator_prompts"] as boolean,
    subagent_resume: values["subagent_resume"] as boolean,
    audit_log: values["audit_log"] as "on" | "off",
  };
  return { config, given: explicit };
}

// EN: Parsed `memory-bank/execution.yaml`; an empty mapping when the file is absent.
// RU: Разобранный `memory-bank/execution.yaml`; пустое отображение, если файла нет.
async function readProjectDocument(path: string): Promise<unknown> {
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return {};
    }
    throw new RunConfigError(`read ${path}: ${(error as Error).message}`, {
      cause: error,
    });
  }
  try {
    return parse(text) as unknown;
  } catch (error) {
    throw new RunConfigError(
      `${path}: invalid YAML: ${(error as Error).message}`,
      { cause: error },
    );
  }
}

/**
 * EN: Execution settings of `root` with every key and the keys the files set themselves: the personal
 * EN: `memory-bank/execution.local.yaml` applies over the project file, and a missing file or key gives its default
 * EN: (`backend: auto`); an invalid value or an unknown key is a `RunConfigError` (exit 5) naming the file and the key.
 * EN: The project file is validated alone first.
 * RU: Настройки выполнения `root` со всеми ключами и ключами, которые задают сами файлы: персональный
 * RU: `memory-bank/execution.local.yaml` накладывается поверх файла проекта, отсутствующий файл или ключ дает значение по
 * RU: умолчанию (`backend: auto`); неверное значение или неизвестный ключ - `RunConfigError` (код 5) с именем файла и
 * RU: ключа. Сначала отдельно проверяется файл проекта.
 */
export async function loadExecutionSettings(
  root: string,
): Promise<ExecutionSettings> {
  const path = join(root, EXECUTION_FILE);
  const raw = await readProjectDocument(path);
  const project = parseExecution(path, raw);
  const personal = await readPersonalSettings(
    root,
    "execution.yaml",
    EXECUTION_SCHEMA,
    (file, key, problem, cause) =>
      new RunConfigError(
        `${join(root, file)}: ${key === null ? "" : `key ${key}: `}${problem}`,
        { cause },
      ),
  );
  if (personal === null) {
    return project;
  }
  return parseExecution(
    join(root, personal.file),
    overlaySettings(isRecord(raw) ? raw : {}, personal.document),
  );
}

/**
 * EN: Execution settings of `root` with every key; see `loadExecutionSettings`.
 * RU: Настройки выполнения `root` со всеми ключами; см. `loadExecutionSettings`.
 */
export async function loadExecutionConfig(
  root: string,
): Promise<ExecutionConfig> {
  return (await loadExecutionSettings(root)).config;
}

/**
 * EN: Execution settings of `root`; the same reader as `loadExecutionConfig`.
 * RU: Настройки выполнения `root`; то же чтение, что и `loadExecutionConfig`.
 */
export function readExecutionConfig(root: string): Promise<ExecutionConfig> {
  return loadExecutionConfig(root);
}

/**
 * EN: `execution.backend` of the intent frontmatter, `null` when absent; a value outside `auto|orca|subagent|session`
 * EN: is a `RunConfigError` (exit 5) naming the file and the key.
 * RU: `execution.backend` из frontmatter намерения, `null`, если ключа нет; значение вне `auto|orca|subagent|session` -
 * RU: `RunConfigError` (код 5) с именем файла и ключа.
 */
export async function readIntentBackend(
  root: string,
  intent: string,
): Promise<BackendSetting | null> {
  const relative = `memory-bank/intents/${intent}/requirements.md`;
  const path = join(root, relative);
  let execution: unknown;
  try {
    execution = (await readFrontmatter(path)).get("execution");
  } catch (error) {
    throw new RunConfigError(`read ${relative}: ${(error as Error).message}`, {
      cause: error,
    });
  }
  if (execution === undefined || execution === null) {
    return null;
  }
  if (!isRecord(execution)) {
    return fail(relative, "execution", "must be a mapping");
  }
  const backend = execution["backend"];
  if (backend === undefined || backend === null) {
    return null;
  }
  const outcome = backendSetting(backend);
  if ("problem" in outcome) {
    return fail(relative, "execution.backend", outcome.problem);
  }
  return backend as BackendSetting;
}

/**
 * EN: Personal `executor` of `memory-bank/model-selection.local.yaml`; `auto` and absent give `null`.
 * RU: Персональный `executor` из `memory-bank/model-selection.local.yaml`; `auto` и отсутствие дают `null`.
 */
export function readPersonalExecutor(
  root: string,
): Promise<"orca" | "subagent" | null> {
  const executor = loadLayers(root).personal.executor;
  return Promise.resolve(
    executor === "orca" || executor === "subagent" ? executor : null,
  );
}
