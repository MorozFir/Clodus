// EN: Loading, validation and merging of `memory-bank/verification.yaml` (design 4.15).
// RU: Загрузка, проверка и слияние `memory-bank/verification.yaml` (п. 4.15 дизайна).
import { accessSync, constants, existsSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { delimiter, isAbsolute, join, relative, resolve } from "node:path";
import { parse as parseYaml } from "yaml";
import { AidlcError } from "../../shared/errors.js";
import { GATE_EXIT } from "../../shared/exit-codes.js";
import { readFrontmatter } from "../../shared/frontmatter.js";
import {
  BUILTIN_ROLES,
  DEFAULT_REQUIRED_ROLES,
  checkRoleList,
  checkSelector,
  orderRoles,
  parseCustomVerifiers,
  selectRoles,
} from "../verifiers/registry.js";
import { canonicalJson } from "./canonical-json.js";
import { resolveGateRefuters } from "./refuter-precedence.js";
import {
  COMMAND_NAMES,
  SINGLE_ROUND_RULE_VERSION,
  type Command,
  type CommandName,
  type EffectiveConfig,
  type EffectiveLoop,
  type LoopAttemptLimits,
  type ProfileConfig,
  type ProjectLoopLimits,
  type SingleRoundLoop,
  type VerificationConfig,
} from "./types.js";

/**
 * EN: Invalid or missing configuration; exit code 5.
 * RU: Неверная или отсутствующая конфигурация; код завершения 5.
 */
export class ConfigError extends AidlcError {
  constructor(message: string, options: { cause?: unknown } = {}) {
    super("config", message, { exitCode: GATE_EXIT.CONFIG, ...options });
  }
}

export const KNOWN_PLACEHOLDERS = ["out", "dir", "regex", "packages"] as const;

export interface PlaceholderValues {
  readonly out?: string;
  readonly dir?: string;
  readonly regex?: string;
  readonly packages?: readonly string[];
}

type Json = Record<string, unknown>;

const DEFAULT_ASSERTION_PATTERNS = [
  "assert.",
  "require.",
  "t.Error",
  "t.Fatal",
  "expect(",
];
const DEFAULT_SKIP_PATTERNS = [
  "t.Skip",
  ".skip(",
  ".only(",
  ".todo(",
  "xit(",
  ".skipIf(",
  ".runIf(",
];
const DEFAULT_THRESHOLDS = {
  changed_line_coverage: 0.8,
  changed_branch_coverage: 0.75,
  stability_runs: 3,
};
const DEFAULT_LOOP = {
  max_fix_passes: 1,
  max_red_attempts: 3,
  max_green_attempts: 3,
  max_fix_attempts: 2,
  max_parallel_refuters: 4,
  refuter_votes: { default: 1, security_high: 3 },
};
// EN: Round limits of a legacy snapshot (written before the single review round), with their old defaults.
// RU: Лимиты раундов снимка прежнего вида (записанного до единственного раунда проверки) с прежними значениями по умолчанию.
const LEGACY_ROUND_LIMITS = { max_rounds: 3, max_extra_rounds: 1 };
const ATTEMPT_KEYS = [
  "max_red_attempts",
  "max_green_attempts",
  "max_fix_attempts",
  "max_parallel_refuters",
  "refuter_votes",
];
// EN: Loop keys removed with the per-round review; a configuration that sets one fails with a named error.
// RU: Ключи цикла, удаленные вместе с проверкой по раундам; конфигурация с таким ключом дает именованную ошибку.
const REMOVED_LOOP_KEYS = ["max_rounds", "max_extra_rounds"];
const RULE_VERSION_KEY = "rule_version";
const REMOVED_LOOP_KEY_MESSAGE =
  "removed: every bolt runs one review round after the green gate; set loop.max_fix_passes (the fix passes after a CP-C fix decision) instead";
const RULE_VERSION_MESSAGE =
  "is not a configuration key: aidlc-gate init writes it into the snapshot of a new bolt; delete it";

/**
 * EN: True when the loop of a snapshot selects the single review round (`rule_version: 2`).
 * RU: True, если цикл снимка выбирает единственный раунд проверки (`rule_version: 2`).
 */
export function isSingleRound(loop: EffectiveLoop): loop is SingleRoundLoop {
  return loop.rule_version === SINGLE_ROUND_RULE_VERSION;
}
const DEFAULT_BLOCKING = {
  severities: ["critical", "high"],
  min_confidence: 0.7,
};
const SEVERITIES = ["critical", "high", "medium", "low", "info"];
const TOP_LEVEL_KEYS = [
  "schema",
  "default_profile",
  "profiles",
  "thresholds",
  "mutation",
  "loop",
  "blocking",
  "checkpoints",
  "exclusions",
  "verifiers",
  "default_roles",
  "required_roles",
  // EN: Execution environment setting, read by `command-timeout.ts` at every run and left out of the snapshot.
  // RU: Параметр среды выполнения; читается `command-timeout.ts` при каждом запуске и не входит в снимок.
  "timeouts",
];
const PROFILE_KEYS = [
  "detect",
  "production_globs",
  "test_globs",
  "commands",
  "report_format",
  "coverage_format",
  "mutation_format",
  "sentinel",
  "assertion_patterns",
  "skip_patterns",
];
const PLACEHOLDER = /\{([A-Za-z_][A-Za-z0-9_]*)\}/g;

function isRecord(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

class Issues {
  readonly list: string[] = [];
  add(path: string, message: string): void {
    this.list.push(`${path}: ${message}`);
  }
}

function stringList(
  value: unknown,
  path: string,
  issues: Issues,
  options: { nonEmpty?: boolean } = {},
): string[] {
  if (
    !Array.isArray(value) ||
    value.some((item) => typeof item !== "string" || item === "")
  ) {
    issues.add(path, "must be an array of non-empty strings");
    return [];
  }
  if (options.nonEmpty === true && value.length === 0) {
    issues.add(path, "must not be empty");
  }
  return value as string[];
}

function unknownKeys(
  value: Json,
  allowed: readonly string[],
  path: string,
  issues: Issues,
): void {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) {
      issues.add(path === "" ? key : `${path}.${key}`, "unknown key");
    }
  }
}

function validateCommand(
  value: unknown,
  path: string,
  issues: Issues,
): Command | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    value.some((item) => typeof item !== "string") ||
    value[0] === ""
  ) {
    issues.add(
      path,
      typeof value === "string"
        ? "must be an argument array (no shell commands), got a string"
        : "must be an argument array of strings with a program as the first item",
    );
    return null;
  }
  const command = value as string[];
  for (const argument of command) {
    for (const match of argument.matchAll(PLACEHOLDER)) {
      const name = match[1] ?? "";
      if (!(KNOWN_PLACEHOLDERS as readonly string[]).includes(name)) {
        issues.add(path, `unknown placeholder {${name}}`);
      } else if (name === "packages" && argument !== "{packages}") {
        issues.add(path, "{packages} must be a whole argument");
      }
    }
  }
  return command;
}

function enumValue<T extends string>(
  value: unknown,
  allowed: readonly T[],
  path: string,
  issues: Issues,
  fallback?: T,
): T {
  if (value === undefined && fallback !== undefined) {
    return fallback;
  }
  if (
    typeof value === "string" &&
    (allowed as readonly string[]).includes(value)
  ) {
    return value as T;
  }
  issues.add(path, `must be one of ${allowed.join(", ")}`);
  return allowed[0] as T;
}

function validateProfile(
  value: unknown,
  path: string,
  issues: Issues,
): ProfileConfig {
  const record = isRecord(value) ? value : {};
  if (!isRecord(value)) {
    issues.add(path, "must be an object");
  }
  unknownKeys(record, PROFILE_KEYS, path, issues);
  const commandsRaw = isRecord(record.commands) ? record.commands : {};
  if (!isRecord(record.commands)) {
    issues.add(`${path}.commands`, "must be an object");
  }
  unknownKeys(commandsRaw, COMMAND_NAMES, `${path}.commands`, issues);
  const commands: Partial<Record<CommandName, Command | null>> = {};
  for (const name of COMMAND_NAMES) {
    // EN: The optional `list` stays absent when it is not given, so a snapshot parses back to the same value.
    // RU: Необязательная `list` остается отсутствующей, если не задана, поэтому снимок разбирается в то же значение.
    if (name === "list" && commandsRaw[name] === undefined) {
      continue;
    }
    commands[name] = validateCommand(
      commandsRaw[name],
      `${path}.commands.${name}`,
      issues,
    );
  }
  if (
    (commands.test ?? null) === null &&
    !issues.list.some((i) => i.includes(`${path}.commands.test`))
  ) {
    issues.add(`${path}.commands.test`, "is required");
  }
  if (typeof record.sentinel !== "string" || record.sentinel === "") {
    issues.add(`${path}.sentinel`, "must be a non-empty string");
  }
  return {
    detect:
      record.detect === undefined
        ? []
        : stringList(record.detect, `${path}.detect`, issues),
    production_globs: stringList(
      record.production_globs,
      `${path}.production_globs`,
      issues,
      { nonEmpty: true },
    ),
    test_globs: stringList(record.test_globs, `${path}.test_globs`, issues, {
      nonEmpty: true,
    }),
    // EN: Every key of `COMMAND_NAMES` except an absent `list` was assigned in the loop above.
    // RU: Каждый ключ `COMMAND_NAMES`, кроме отсутствующей `list`, назначен в цикле выше.
    commands: commands as ProfileConfig["commands"],
    report_format: enumValue(
      record.report_format,
      ["go-test-json", "vitest-json"],
      `${path}.report_format`,
      issues,
    ),
    coverage_format: enumValue(
      record.coverage_format,
      ["go-coverprofile", "lcov"],
      `${path}.coverage_format`,
      issues,
    ),
    mutation_format: enumValue(
      record.mutation_format,
      ["mutation-testing-json"],
      `${path}.mutation_format`,
      issues,
      "mutation-testing-json",
    ),
    sentinel: typeof record.sentinel === "string" ? record.sentinel : "",
    assertion_patterns:
      record.assertion_patterns === undefined
        ? DEFAULT_ASSERTION_PATTERNS
        : stringList(
            record.assertion_patterns,
            `${path}.assertion_patterns`,
            issues,
          ),
    skip_patterns:
      record.skip_patterns === undefined
        ? DEFAULT_SKIP_PATTERNS
        : stringList(record.skip_patterns, `${path}.skip_patterns`, issues),
  };
}

function ratio(
  record: Json,
  key: string,
  fallback: number,
  path: string,
  issues: Issues,
): number {
  const value = record[key] ?? fallback;
  if (typeof value !== "number" || value < 0 || value > 1) {
    issues.add(`${path}.${key}`, "must be a number in [0, 1]");
    return fallback;
  }
  return value;
}

function count(
  record: Json,
  key: string,
  fallback: number,
  min: number,
  path: string,
  issues: Issues,
): number {
  const value = record[key] ?? fallback;
  if (typeof value !== "number" || !Number.isInteger(value) || value < min) {
    issues.add(`${path}.${key}`, `must be an integer >= ${String(min)}`);
    return fallback;
  }
  return value;
}

function section(
  value: unknown,
  path: string,
  allowed: readonly string[],
  issues: Issues,
): Json {
  if (value === undefined) {
    return {};
  }
  if (!isRecord(value)) {
    issues.add(path, "must be an object");
    return {};
  }
  unknownKeys(value, allowed, path, issues);
  return value;
}

interface ValidatedSections<L> {
  readonly thresholds: VerificationConfig["thresholds"];
  readonly mutation: VerificationConfig["mutation"];
  readonly loop: L;
  readonly blocking: VerificationConfig["blocking"];
  readonly checkpoints: VerificationConfig["checkpoints"];
  readonly exclusions: VerificationConfig["exclusions"];
  readonly verifiers: VerificationConfig["verifiers"];
  readonly default_roles: VerificationConfig["default_roles"];
  readonly required_roles: VerificationConfig["required_roles"];
}

// EN: Validates the `loop` section; one validator for the project config and one for snapshots.
// RU: Проверяет раздел `loop`; один валидатор для конфигурации проекта и один для снимков.
type LoopValidator<L> = (value: unknown, issues: Issues) => L;

// EN: The attempt and refuter limits of a loop section.
// RU: Лимиты попыток и рефьютеров раздела цикла.
function attemptLimits(loopRaw: Json, issues: Issues): LoopAttemptLimits {
  const votesRaw = section(
    loopRaw.refuter_votes,
    "loop.refuter_votes",
    ["default", "security_high"],
    issues,
  );
  return {
    max_red_attempts: count(
      loopRaw,
      "max_red_attempts",
      DEFAULT_LOOP.max_red_attempts,
      1,
      "loop",
      issues,
    ),
    max_green_attempts: count(
      loopRaw,
      "max_green_attempts",
      DEFAULT_LOOP.max_green_attempts,
      1,
      "loop",
      issues,
    ),
    max_fix_attempts: count(
      loopRaw,
      "max_fix_attempts",
      DEFAULT_LOOP.max_fix_attempts,
      1,
      "loop",
      issues,
    ),
    max_parallel_refuters: count(
      loopRaw,
      "max_parallel_refuters",
      DEFAULT_LOOP.max_parallel_refuters,
      1,
      "loop",
      issues,
    ),
    refuter_votes: {
      default: count(
        votesRaw,
        "default",
        DEFAULT_LOOP.refuter_votes.default,
        1,
        "loop.refuter_votes",
        issues,
      ),
      security_high: count(
        votesRaw,
        "security_high",
        DEFAULT_LOOP.refuter_votes.security_high,
        1,
        "loop.refuter_votes",
        issues,
      ),
    },
  };
}

/**
 * EN: `loop` of the project config or of a bolt override: the removed round limits and `rule_version` fail with named
 * EN: messages that point to the replacement; `max_fix_passes` defaults to 1.
 * RU: `loop` конфигурации проекта или переопределения болта: удаленные лимиты раундов и `rule_version` дают
 * RU: именованные сообщения с указанием замены; `max_fix_passes` по умолчанию 1.
 */
function validateProjectLoop(
  value: unknown,
  issues: Issues,
): ProjectLoopLimits {
  let rest = value;
  if (isRecord(value)) {
    const kept: Json = {};
    for (const [key, item] of Object.entries(value)) {
      if (REMOVED_LOOP_KEYS.includes(key)) {
        issues.add(`loop.${key}`, REMOVED_LOOP_KEY_MESSAGE);
      } else if (key === RULE_VERSION_KEY) {
        issues.add(`loop.${key}`, RULE_VERSION_MESSAGE);
      } else {
        kept[key] = item;
      }
    }
    rest = kept;
  }
  const loopRaw = section(rest, "loop", Object.keys(DEFAULT_LOOP), issues);
  return {
    max_fix_passes: count(
      loopRaw,
      "max_fix_passes",
      DEFAULT_LOOP.max_fix_passes,
      1,
      "loop",
      issues,
    ),
    ...attemptLimits(loopRaw, issues),
  };
}

/**
 * EN: `loop` of a snapshot: `rule_version: 2` is the single review round; without `rule_version` it is the legacy loop
 * EN: with `max_rounds` and `max_extra_rounds`, validated as before the change.
 * RU: `loop` снимка: `rule_version: 2` - единственный раунд проверки; без `rule_version` - прежний цикл с `max_rounds`
 * RU: и `max_extra_rounds`, проверяемый как до изменения.
 */
function validateSnapshotLoop(value: unknown, issues: Issues): EffectiveLoop {
  const version = isRecord(value) ? value[RULE_VERSION_KEY] : undefined;
  if (version === undefined) {
    const loopRaw = section(
      value,
      "loop",
      [...Object.keys(LEGACY_ROUND_LIMITS), ...ATTEMPT_KEYS],
      issues,
    );
    return {
      max_rounds: count(
        loopRaw,
        "max_rounds",
        LEGACY_ROUND_LIMITS.max_rounds,
        1,
        "loop",
        issues,
      ),
      max_extra_rounds: count(
        loopRaw,
        "max_extra_rounds",
        LEGACY_ROUND_LIMITS.max_extra_rounds,
        0,
        "loop",
        issues,
      ),
      ...attemptLimits(loopRaw, issues),
    };
  }
  if (version !== SINGLE_ROUND_RULE_VERSION) {
    issues.add(
      "loop.rule_version",
      `must be ${String(SINGLE_ROUND_RULE_VERSION)} (single review round) or absent (legacy snapshot)`,
    );
  }
  const loopRaw = section(
    value,
    "loop",
    [RULE_VERSION_KEY, "max_fix_passes", ...ATTEMPT_KEYS],
    issues,
  );
  return {
    rule_version: SINGLE_ROUND_RULE_VERSION,
    max_fix_passes: count(
      loopRaw,
      "max_fix_passes",
      DEFAULT_LOOP.max_fix_passes,
      1,
      "loop",
      issues,
    ),
    ...attemptLimits(loopRaw, issues),
  };
}

function validateSections<L>(
  raw: Json,
  issues: Issues,
  validateLoop: LoopValidator<L>,
): ValidatedSections<L> {
  const thresholdsRaw = section(
    raw.thresholds,
    "thresholds",
    Object.keys(DEFAULT_THRESHOLDS),
    issues,
  );
  const thresholds = {
    changed_line_coverage: ratio(
      thresholdsRaw,
      "changed_line_coverage",
      DEFAULT_THRESHOLDS.changed_line_coverage,
      "thresholds",
      issues,
    ),
    changed_branch_coverage: ratio(
      thresholdsRaw,
      "changed_branch_coverage",
      DEFAULT_THRESHOLDS.changed_branch_coverage,
      "thresholds",
      issues,
    ),
    stability_runs: count(
      thresholdsRaw,
      "stability_runs",
      DEFAULT_THRESHOLDS.stability_runs,
      1,
      "thresholds",
      issues,
    ),
  };
  const mutationRaw = section(raw.mutation, "mutation", ["mode"], issues);
  const mutation = {
    mode: enumValue(
      mutationRaw.mode,
      ["off", "advisory", "gate"],
      "mutation.mode",
      issues,
      "advisory",
    ),
  };
  const loop = validateLoop(raw.loop, issues);
  const blockingRaw = section(
    raw.blocking,
    "blocking",
    ["severities", "min_confidence"],
    issues,
  );
  const severities =
    blockingRaw.severities === undefined
      ? DEFAULT_BLOCKING.severities
      : stringList(blockingRaw.severities, "blocking.severities", issues);
  for (const severity of severities) {
    if (!SEVERITIES.includes(severity)) {
      issues.add("blocking.severities", `unknown severity ${severity}`);
    }
  }
  const blocking = {
    severities,
    min_confidence: ratio(
      blockingRaw,
      "min_confidence",
      DEFAULT_BLOCKING.min_confidence,
      "blocking",
      issues,
    ),
  };
  const checkpointsRaw = section(
    raw.checkpoints,
    "checkpoints",
    ["implement"],
    issues,
  );
  const checkpoints = {
    implement: enumValue(
      checkpointsRaw.implement,
      ["auto", "human"],
      "checkpoints.implement",
      issues,
      "auto",
    ),
  };
  const exclusions: VerificationConfig["exclusions"][number][] = [];
  if (raw.exclusions !== undefined) {
    if (!Array.isArray(raw.exclusions)) {
      issues.add("exclusions", "must be an array");
    } else {
      raw.exclusions.forEach((item: unknown, index: number) => {
        const path = `exclusions[${String(index)}]`;
        if (!isRecord(item) || typeof item.id !== "string" || item.id === "") {
          issues.add(path, "must be an object with a non-empty id");
          return;
        }
        unknownKeys(item, ["id", "role", "category", "claim"], path, issues);
        exclusions.push({
          id: item.id,
          ...(typeof item.role === "string" ? { role: item.role } : {}),
          ...(typeof item.category === "string"
            ? { category: item.category }
            : {}),
          ...(typeof item.claim === "string" ? { claim: item.claim } : {}),
        });
      });
    }
  }
  const registryProblems: string[] = [];
  const verifiers = parseCustomVerifiers(
    raw.verifiers,
    "verifiers",
    registryProblems,
  );
  const defaultRoles =
    raw.default_roles === undefined
      ? [...BUILTIN_ROLES]
      : checkRoleList(
          raw.default_roles,
          "default_roles",
          verifiers,
          registryProblems,
        );
  const requiredRoles =
    raw.required_roles === undefined
      ? [...DEFAULT_REQUIRED_ROLES]
      : requiredRoleList(raw.required_roles, verifiers, registryProblems);
  for (const problem of registryProblems) {
    const split = problem.indexOf(": ");
    issues.add(problem.slice(0, split), problem.slice(split + 2));
  }
  return {
    thresholds,
    mutation,
    loop,
    blocking,
    checkpoints,
    exclusions,
    verifiers,
    default_roles: defaultRoles,
    required_roles: requiredRoles,
  };
}

// EN: `required_roles`: registered role ids; an empty list means no role is required.
// RU: `required_roles`: зарегистрированные идентификаторы ролей; пустой список означает, что обязательных ролей нет.
function requiredRoleList(
  value: unknown,
  verifiers: VerificationConfig["verifiers"],
  problems: string[],
): string[] {
  if (Array.isArray(value) && value.length === 0) {
    return [];
  }
  return checkRoleList(value, "required_roles", verifiers, problems);
}

// EN: A validated config whose `loop` has the shape `L` of its loop validator.
// RU: Проверенная конфигурация, у которой `loop` имеет вид `L` своего валидатора цикла.
type ValidatedConfig<L> = Omit<VerificationConfig, "loop"> & {
  readonly loop: L;
};

function validateConfig<L>(
  raw: unknown,
  origin: string,
  validateLoop: LoopValidator<L>,
): ValidatedConfig<L> {
  const issues = new Issues();
  if (!isRecord(raw)) {
    throw new ConfigError(`${origin}: the config must be a YAML mapping`);
  }
  unknownKeys(raw, TOP_LEVEL_KEYS, "", issues);
  if (raw.schema !== "aidlc-verification/v1") {
    issues.add("schema", 'must be "aidlc-verification/v1"');
  }
  const profilesRaw = isRecord(raw.profiles) ? raw.profiles : {};
  if (!isRecord(raw.profiles) || Object.keys(profilesRaw).length === 0) {
    issues.add("profiles", "must define at least one profile");
  }
  const profiles: Record<string, ProfileConfig> = {};
  for (const [name, value] of Object.entries(profilesRaw)) {
    profiles[name] = validateProfile(value, `profiles.${name}`, issues);
  }
  const defaultProfile = raw.default_profile;
  if (defaultProfile !== undefined) {
    if (typeof defaultProfile !== "string" || !(defaultProfile in profiles)) {
      issues.add(
        "default_profile",
        `refers to an unknown profile "${typeof defaultProfile === "string" ? defaultProfile : JSON.stringify(defaultProfile)}"`,
      );
    }
  }
  const sections = validateSections(raw, issues, validateLoop);
  if (issues.list.length > 0) {
    throw new ConfigError(
      `${origin}: invalid verification config:\n- ${issues.list.join("\n- ")}`,
    );
  }
  return {
    schema: "aidlc-verification/v1",
    ...(typeof defaultProfile === "string"
      ? { default_profile: defaultProfile }
      : {}),
    profiles,
    ...sections,
  };
}

/**
 * EN: Parses and validates the YAML text; defaults are applied to omitted sections.
 * RU: Разбирает и проверяет текст YAML; для пропущенных разделов подставляются значения по умолчанию.
 */
export function parseVerificationConfig(
  source: string,
  origin = "verification.yaml",
): VerificationConfig {
  let raw: unknown;
  try {
    raw = parseYaml(source);
  } catch (error) {
    throw new ConfigError(
      `${origin}: cannot parse YAML: ${(error as Error).message}`,
      {
        cause: error,
      },
    );
  }
  return validateConfig(raw, origin, validateProjectLoop);
}

/**
 * EN: Reads and validates the config file.
 * RU: Читает и проверяет файл конфигурации.
 */
export async function loadVerificationConfig(
  path: string,
): Promise<VerificationConfig> {
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (error) {
    throw new ConfigError(
      `verification config not found: ${path}; create it with schema "aidlc-verification/v1" (design 4.15)`,
      { cause: error },
    );
  }
  return parseVerificationConfig(text, path);
}

function mergeDeep(base: unknown, patch: unknown): unknown {
  if (isRecord(base) && isRecord(patch)) {
    const merged: Json = { ...base };
    for (const [key, value] of Object.entries(patch)) {
      merged[key] = key in base ? mergeDeep(base[key], value) : value;
    }
    return merged;
  }
  return patch;
}

// EN: The removed review-mode key of `bolt.md`.
// RU: Удаленный ключ режима проверки в `bolt.md`.
const REVIEW_KEY = "review";

function reviewKeyError(where: string): ConfigError {
  return new ConfigError(
    `${where}: key "${REVIEW_KEY}" is removed: every bolt gets one review round, at the end of the bolt after the green gate; delete the key ${REVIEW_KEY}`,
  );
}

const OVERRIDE_SECTIONS = [
  "loop",
  "thresholds",
  "mutation",
  "blocking",
  "checkpoints",
  "profiles",
  "exclusions",
];

function normalizeOverride(override: unknown): {
  sections: Json;
  profile: string | undefined;
  globs: Json;
  stubFiles: unknown;
  roles: unknown;
  rolesSelectedBy: unknown;
} {
  if (override === undefined || override === null) {
    return {
      sections: {},
      profile: undefined,
      globs: {},
      stubFiles: [],
      roles: undefined,
      rolesSelectedBy: undefined,
    };
  }
  if (!isRecord(override)) {
    throw new ConfigError("bolt verification override must be a mapping");
  }
  const sections: Json = {};
  const globs: Json = {};
  let profile: string | undefined;
  let stubFiles: unknown = [];
  let roles: unknown;
  let rolesSelectedBy: unknown;
  for (const [key, value] of Object.entries(override)) {
    if (key === "roles") {
      roles = value;
    } else if (key === "roles_selected_by") {
      rolesSelectedBy = value;
    } else if (key === "profile") {
      if (typeof value !== "string") {
        throw new ConfigError("override.profile must be a string");
      }
      profile = value;
    } else if (key === "production_globs" || key === "test_globs") {
      globs[key] = value;
    } else if (key === "stub_files") {
      stubFiles = value;
    } else if (key === "timeouts") {
      // EN: Read and validated by `command-timeout.ts`, not merged into the effective config.
      // RU: Читается и проверяется в `command-timeout.ts`, в эффективную конфигурацию не входит.
    } else if (OVERRIDE_SECTIONS.includes(key)) {
      sections[key] = mergeDeep(sections[key] ?? {}, value);
    } else if (
      key in DEFAULT_LOOP ||
      REMOVED_LOOP_KEYS.includes(key) ||
      key === RULE_VERSION_KEY
    ) {
      // EN: Removed keys and `rule_version` are routed to `loop`, where validation names them.
      // RU: Удаленные ключи и `rule_version` направляются в `loop`, где проверка их называет.
      sections.loop = mergeDeep(sections.loop ?? {}, { [key]: value });
    } else if (key === REVIEW_KEY) {
      throw reviewKeyError("override");
    } else if (key in DEFAULT_THRESHOLDS) {
      sections.thresholds = mergeDeep(sections.thresholds ?? {}, {
        [key]: value,
      });
    } else {
      throw new ConfigError(`override: unknown key "${key}"`);
    }
  }
  return { sections, profile, globs, stubFiles, roles, rolesSelectedBy };
}

// EN: The selection of a bolt, refused when the roles or the selector are missing or invalid. Without
// EN: `requireSelection` a bolt that sets no roles gets no selection; roles that are present are still validated.
// RU: Выбор ролей болта; отказ, если роли или выбравший не заданы или неверны. Без `requireSelection` болт без ролей
// RU: не получает выбора; заданные роли все равно проверяются.
function verifierSelection(input: {
  readonly custom: VerificationConfig["verifiers"];
  readonly requiredRoles: readonly string[];
  readonly roles: unknown;
  readonly rolesSelectedBy: unknown;
  readonly requireSelection: boolean;
}): EffectiveConfig["verifiers"] {
  if (!input.requireSelection && input.roles === undefined) {
    return undefined;
  }
  const { roles, problems } = selectRoles({
    custom: input.custom,
    requiredRoles: input.requiredRoles,
    requested: input.roles,
  });
  const selector = input.requireSelection
    ? checkSelector(input.rolesSelectedBy, problems)
    : "";
  if (problems.length > 0) {
    throw new ConfigError(
      `verifier selection refused:\n- ${problems.join("\n- ")}`,
    );
  }
  return {
    custom: input.custom,
    roles,
    ...(selector === "" ? {} : { roles_selected_by: selector }),
  };
}

function pickProfile(
  config: VerificationConfig,
  cwd: string,
  requested: string | undefined,
): string {
  if (requested !== undefined) {
    if (!(requested in config.profiles)) {
      throw new ConfigError(`unknown profile "${requested}"`);
    }
    return requested;
  }
  const detected = Object.entries(config.profiles)
    .filter(
      ([, profile]) =>
        profile.detect.length > 0 &&
        profile.detect.every((file) => existsSync(join(cwd, file))),
    )
    .map(([name]) => name);
  if (detected.length === 1) {
    return detected[0] as string;
  }
  if (config.default_profile !== undefined) {
    return config.default_profile;
  }
  throw new ConfigError(
    detected.length === 0
      ? "no profile detected and no default_profile is set; set default_profile in memory-bank/verification.yaml"
      : `profiles ${detected.join(", ")} are detected and no default_profile is set; set default_profile in memory-bank/verification.yaml`,
  );
}

/**
 * EN: Applies bolt overrides to the project config and resolves one profile.
 * RU: Применяет переопределения болта к конфигурации проекта и выбирает один профиль.
 */
export function resolveEffectiveConfig(
  config: VerificationConfig,
  options: { cwd: string; override?: unknown; requireSelection?: boolean },
): EffectiveConfig {
  const {
    sections,
    profile: requested,
    globs,
    stubFiles,
    roles: requestedRoles,
    rolesSelectedBy,
  } = normalizeOverride(options.override);
  const merged = mergeDeep(
    JSON.parse(JSON.stringify(config)) as Json,
    sections,
  ) as Json;
  const validated = validateConfig(
    merged,
    "bolt override",
    validateProjectLoop,
  );
  const name = pickProfile(validated, options.cwd, requested);
  const base = validated.profiles[name] as ProfileConfig;
  let profileConfig = base;
  if (Object.keys(globs).length > 0) {
    const withGlobs = validateConfig(
      {
        ...(JSON.parse(JSON.stringify(validated)) as Json),
        profiles: {
          [name]: { ...(JSON.parse(JSON.stringify(base)) as Json), ...globs },
        },
        default_profile: name,
      },
      "bolt override",
      validateProjectLoop,
    );
    profileConfig = withGlobs.profiles[name] as ProfileConfig;
  }
  const issues = new Issues();
  const stubs = stringList(stubFiles, "stub_files", issues);
  if (issues.list.length > 0) {
    throw new ConfigError(`bolt override: ${issues.list.join("; ")}`);
  }
  const verifiers = verifierSelection({
    custom: validated.verifiers,
    requiredRoles: validated.required_roles,
    roles: requestedRoles,
    rolesSelectedBy,
    requireSelection: options.requireSelection ?? true,
  });
  return {
    schema: "aidlc-verification/v1",
    profile: name,
    profile_config: profileConfig,
    thresholds: validated.thresholds,
    mutation: validated.mutation,
    // EN: Every new snapshot selects the single review round; the version is never read from the configuration.
    // RU: Каждый новый снимок выбирает единственный раунд проверки; версия никогда не берется из конфигурации.
    loop: { ...validated.loop, rule_version: SINGLE_ROUND_RULE_VERSION },
    blocking: validated.blocking,
    checkpoints: validated.checkpoints,
    exclusions: validated.exclusions,
    stub_files: stubs,
    ...(verifiers === undefined ? {} : { verifiers }),
  };
}

/**
 * EN: Loads the project config and the `verification` block of the bolt file, then merges them.
 * RU: Загружает конфигурацию проекта и блок `verification` файла болта, затем объединяет их.
 */
export async function loadEffectiveConfig(options: {
  cwd: string;
  bolt: string;
  configPath?: string;
  requireSelection?: boolean;
}): Promise<EffectiveConfig> {
  const configPath =
    options.configPath ?? join(options.cwd, "memory-bank", "verification.yaml");
  const config = await loadVerificationConfig(configPath);
  const boltPath = join(
    options.cwd,
    "memory-bank",
    "bolts",
    options.bolt,
    "bolt.md",
  );
  let override: unknown;
  let review: unknown;
  try {
    const frontmatter = await readFrontmatter(boltPath);
    override = frontmatter.get("verification");
    review = frontmatter.get(REVIEW_KEY);
  } catch (error) {
    throw new ConfigError(`cannot read bolt file ${boltPath}`, {
      cause: error,
    });
  }
  if (review !== undefined) {
    throw reviewKeyError(boltPath);
  }
  const effective = resolveEffectiveConfig(config, {
    cwd: options.cwd,
    override,
    ...(options.requireSelection === undefined
      ? {}
      : { requireSelection: options.requireSelection }),
  });
  const refuters = await resolveGateRefuters({
    root: options.cwd,
    project: {
      file: relativeFile(options.cwd, configPath),
      value: await projectRefuters(configPath),
    },
    bolt: {
      file: `memory-bank/bolts/${options.bolt}/bolt.md`,
      value: boltRefuters(override),
    },
  });
  writeOnce(
    `max_parallel_refuters: ${String(refuters.value)} (${refuters.source})`,
    false,
  );
  for (const text of refuters.warnings) {
    writeOnce(text, true);
  }
  return {
    ...effective,
    loop: { ...effective.loop, max_parallel_refuters: refuters.value },
  };
}

// EN: Lines already written by this process (each warning is printed once).
// RU: Строки, уже записанные этим процессом (каждое предупреждение печатается один раз).
const printed = new Set<string>();

function writeOnce(text: string, once: boolean): void {
  if (once) {
    if (printed.has(text)) {
      return;
    }
    printed.add(text);
  }
  process.stderr.write(`${text}\n`);
}

function relativeFile(cwd: string, path: string): string {
  const rel = relative(cwd, path);
  return rel.startsWith("..") || isAbsolute(rel) ? path : rel;
}

function refutersValue(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value)
    ? value
    : undefined;
}

// EN: The raw `loop.max_parallel_refuters` of the project file, `undefined` when the file does not set it.
// RU: Исходное `loop.max_parallel_refuters` файла проекта, `undefined`, если файл его не задает.
async function projectRefuters(path: string): Promise<number | undefined> {
  const raw: unknown = parseYaml(await readFile(path, "utf8"));
  const loop = isRecord(raw) ? raw["loop"] : undefined;
  return isRecord(loop)
    ? refutersValue(loop["max_parallel_refuters"])
    : undefined;
}

// EN: The value of the bolt override, given flat or inside `loop`; `loop` wins as in the override merge.
// RU: Значение переопределения болта, заданное плоско или внутри `loop`; `loop` важнее, как при слиянии.
function boltRefuters(override: unknown): number | undefined {
  if (!isRecord(override)) {
    return undefined;
  }
  const loop = override["loop"];
  const nested = isRecord(loop)
    ? refutersValue(loop["max_parallel_refuters"])
    : undefined;
  return nested ?? refutersValue(override["max_parallel_refuters"]);
}

/**
 * EN: Canonical JSON of the effective config; identical inputs give identical bytes.
 * RU: Каноничный JSON эффективной конфигурации; одинаковые входные данные дают одинаковые байты.
 */
export function snapshotConfig(config: EffectiveConfig): string {
  return canonicalJson(config);
}

/**
 * EN: Restores and validates an effective config from its snapshot.
 * RU: Восстанавливает и проверяет эффективную конфигурацию из снимка.
 */
export function parseSnapshot(text: string): EffectiveConfig {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    throw new ConfigError("invalid config snapshot: not JSON", {
      cause: error,
    });
  }
  if (!isRecord(raw) || typeof raw.profile !== "string") {
    throw new ConfigError("invalid config snapshot: missing profile");
  }
  const validated = validateConfig(
    {
      schema: raw.schema,
      default_profile: raw.profile,
      profiles: { [raw.profile]: raw.profile_config },
      thresholds: raw.thresholds,
      mutation: raw.mutation,
      loop: raw.loop,
      blocking: raw.blocking,
      checkpoints: raw.checkpoints,
      exclusions: raw.exclusions,
      ...(isRecord(raw.verifiers) ? { verifiers: raw.verifiers.custom } : {}),
    },
    "config snapshot",
    validateSnapshotLoop,
  );
  const issues = new Issues();
  const stubs = stringList(raw.stub_files ?? [], "stub_files", issues);
  if (issues.list.length > 0) {
    throw new ConfigError(`invalid config snapshot: ${issues.list.join("; ")}`);
  }
  let verifiers: EffectiveConfig["verifiers"];
  if (raw.verifiers !== undefined) {
    if (!isRecord(raw.verifiers)) {
      throw new ConfigError(
        "invalid config snapshot: verifiers must be an object",
      );
    }
    const problems: string[] = [];
    const roles = checkRoleList(
      raw.verifiers.roles,
      "verifiers.roles",
      validated.verifiers,
      problems,
    );
    if (problems.length > 0) {
      throw new ConfigError(`invalid config snapshot: ${problems.join("; ")}`);
    }
    const selector = raw.verifiers.roles_selected_by;
    if (
      selector !== undefined &&
      (typeof selector !== "string" || selector === "")
    ) {
      throw new ConfigError(
        "invalid config snapshot: verifiers.roles_selected_by must be a non-empty string",
      );
    }
    verifiers = {
      custom: validated.verifiers,
      roles: orderRoles(roles),
      ...(selector === undefined ? {} : { roles_selected_by: selector }),
    };
  }
  return {
    schema: "aidlc-verification/v1",
    profile: raw.profile,
    profile_config: validated.profiles[raw.profile] as ProfileConfig,
    thresholds: validated.thresholds,
    mutation: validated.mutation,
    loop: validated.loop,
    blocking: validated.blocking,
    checkpoints: validated.checkpoints,
    exclusions: validated.exclusions,
    stub_files: stubs,
    ...(verifiers === undefined ? {} : { verifiers }),
  };
}

/**
 * EN: Substitutes known placeholders in one pass; `{packages}` expands into several arguments.
 * RU: Подставляет известные заполнители за один проход; `{packages}` раскрывается в несколько аргументов.
 */
export function expandCommand(
  command: Command,
  values: PlaceholderValues,
): string[] {
  const expanded: string[] = [];
  for (const argument of command) {
    if (argument === "{packages}") {
      if (values.packages === undefined) {
        throw new ConfigError("placeholder {packages} has no value");
      }
      expanded.push(...values.packages);
      continue;
    }
    expanded.push(
      argument.replace(PLACEHOLDER, (_token, name: string) => {
        if (name === "packages") {
          throw new ConfigError("{packages} must be a whole argument");
        }
        if (!(KNOWN_PLACEHOLDERS as readonly string[]).includes(name)) {
          throw new ConfigError(`unknown placeholder {${name}}`);
        }
        const value = values[name as "out" | "dir" | "regex"];
        if (value === undefined) {
          throw new ConfigError(`placeholder {${name}} has no value`);
        }
        return value;
      }),
    );
  }
  return expanded;
}

function isExecutable(path: string): boolean {
  try {
    accessSync(path, constants.X_OK);
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

function findProgram(program: string, pathEnv: string): boolean {
  if (program.includes("/")) {
    return isExecutable(isAbsolute(program) ? program : resolve(program));
  }
  return pathEnv
    .split(delimiter)
    .filter((dir) => dir !== "")
    .some((dir) => isExecutable(join(dir, program)));
}

/**
 * EN: Checks that the program of every named command exists; a missing tool is exit 5 naming the command.
 * RU: Проверяет, что программа каждой указанной команды существует; отсутствие инструмента - код 5 с именем команды.
 */
export function preflightTools(
  config: EffectiveConfig,
  names: readonly CommandName[],
  options: { pathEnv?: string } = {},
): void {
  const pathEnv = options.pathEnv ?? process.env.PATH ?? "";
  for (const name of names) {
    const command = config.profile_config.commands[name];
    if (command === null || command === undefined) {
      if (name === "mutation" && config.mutation.mode === "gate") {
        throw new ConfigError(
          `mutation.mode is "gate" but commands.mutation is not configured for profile ${config.profile}`,
        );
      }
      continue;
    }
    const program = command[0] as string;
    if (!findProgram(program, pathEnv)) {
      throw new ConfigError(
        `tool "${program}" for commands.${name} (profile ${config.profile}) is not installed or not executable`,
      );
    }
  }
}
