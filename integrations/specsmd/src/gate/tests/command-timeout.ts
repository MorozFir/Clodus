// EN: Command timeout of the red and green gate steps: an execution environment setting read at every gate run.
// RU: Таймаут команд шагов ворот red и green: параметр среды выполнения, читаемый при каждом запуске ворот.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import { DEFAULT_EXEC_TIMEOUT_MS } from "../../shared/exec.js";
import { readFrontmatter } from "../../shared/frontmatter.js";
import { ConfigError } from "./config.js";

/** EN: Environment variable that overrides every file value. RU: Переменная окружения, переопределяющая значения из файлов. */
export const COMMAND_TIMEOUT_ENV = "AIDLC_GATE_COMMAND_TIMEOUT_MS";

/** EN: Timeout when nothing is configured. RU: Таймаут, если ничего не настроено. */
export const DEFAULT_COMMAND_TIMEOUT_MS = DEFAULT_EXEC_TIMEOUT_MS;

export interface CommandTimeoutOptions {
  /** EN: Work tree root. RU: Корень рабочего дерева. */
  readonly root: string;
  /** EN: Path of `bolt.md`. RU: Путь к `bolt.md`. */
  readonly boltFile: string;
  readonly env: Readonly<Record<string, string | undefined>>;
  /** EN: Project config path; default `memory-bank/verification.yaml`. RU: Путь к конфигурации проекта. */
  readonly configPath?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function positiveInteger(value: unknown, name: string): number {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) {
    return value;
  }
  throw new ConfigError(
    `${name} must be a positive integer of milliseconds, got ${JSON.stringify(value)}`,
  );
}

/**
 * EN: `timeouts.command_ms` of a parsed mapping, or `undefined` when the key is absent.
 * RU: `timeouts.command_ms` разобранного отображения или `undefined`, если ключа нет.
 */
function fromMapping(raw: unknown, name: string): number | undefined {
  if (!isRecord(raw) || raw.timeouts === undefined) {
    return undefined;
  }
  if (!isRecord(raw.timeouts)) {
    throw new ConfigError(
      `${name.replace(/\.command_ms$/, "")} must be a mapping`,
    );
  }
  const value = raw.timeouts.command_ms;
  return value === undefined ? undefined : positiveInteger(value, name);
}

async function fromProjectFile(path: string): Promise<number | undefined> {
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch {
    return undefined;
  }
  let raw: unknown;
  try {
    raw = parseYaml(text);
  } catch (error) {
    throw new ConfigError(
      `${path}: cannot parse YAML: ${(error as Error).message}`,
      {
        cause: error,
      },
    );
  }
  return fromMapping(raw, "timeouts.command_ms");
}

async function fromBoltFile(path: string): Promise<number | undefined> {
  let override: unknown;
  try {
    override = (await readFrontmatter(path)).get("verification");
  } catch (error) {
    throw new ConfigError(`cannot read bolt file ${path}`, { cause: error });
  }
  return fromMapping(override, "verification.timeouts.command_ms");
}

function fromEnvironment(
  env: Readonly<Record<string, string | undefined>>,
): number | undefined {
  const text = env[COMMAND_TIMEOUT_ENV];
  if (text === undefined || text === "") {
    return undefined;
  }
  return positiveInteger(
    /^[0-9]+$/.test(text) ? Number(text) : text,
    COMMAND_TIMEOUT_ENV,
  );
}

/**
 * EN: Timeout of every gate command step in milliseconds: environment, then bolt override, then project file, then
 * EN: the default. Invalid values raise `ConfigError` (exit 5) naming the key or variable. The value is not part of the
 * EN: config snapshot taken at `init`, so a running loop uses the current value.
 * RU: Таймаут каждого командного шага ворот в миллисекундах: окружение, затем переопределение болта, затем файл
 * RU: проекта, затем значение по умолчанию. Неверные значения вызывают `ConfigError` (код 5) с именем ключа или
 * RU: переменной. Значение не входит в снимок конфигурации при `init`, поэтому работающий цикл берет текущее значение.
 */
export async function resolveCommandTimeout(
  options: CommandTimeoutOptions,
): Promise<number> {
  const configPath =
    options.configPath ??
    join(options.root, "memory-bank", "verification.yaml");
  const project = await fromProjectFile(configPath);
  const bolt = await fromBoltFile(options.boltFile);
  const environment = fromEnvironment(options.env);
  return environment ?? bolt ?? project ?? DEFAULT_COMMAND_TIMEOUT_MS;
}
