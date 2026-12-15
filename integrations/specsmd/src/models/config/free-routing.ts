// EN: Validation of the `free_routing` block of the project rules.
// RU: Проверка блока `free_routing` правил проекта.
import {
  at,
  checkModelId,
  isRecord,
  rejectUnknown,
  type Issues,
} from "./check.js";
import type { FreeRouting } from "./types.js";

export const DEFAULT_FREE_STAGES: readonly string[] = [
  "construction.worker",
  "construction.spike.document",
  "construction.tdd.report",
];
export const DEFAULT_COOLDOWN_MINUTES = 60;
export const MIN_COOLDOWN_MINUTES = 1;
export const MAX_COOLDOWN_MINUTES = 1440;

// EN: Stages that never use free models, whatever the rules say.
// RU: Стадии, которые никогда не используют бесплатные модели, что бы ни говорили правила.
export const NEVER_FREE_STAGES: readonly string[] = [
  "verify.security-verifier",
];

/**
 * EN: Rules of an absent block: routing disabled, defaults for the rest.
 * RU: Правила отсутствующего блока: маршрутизация выключена, остальное по умолчанию.
 */
export function defaultFreeRouting(): FreeRouting {
  return {
    enabled: false,
    stages: DEFAULT_FREE_STAGES,
    cooldown_minutes: DEFAULT_COOLDOWN_MINUTES,
    models: null,
  };
}

/**
 * EN: Checks the block, pushes issues naming the key and returns the rules with defaults applied.
 * EN: `constraints` is the raw `constraints` value (used for `min_tier: deep`).
 * RU: Проверяет блок, добавляет замечания с именем ключа и возвращает правила со значениями по умолчанию.
 * RU: `constraints` - исходное значение `constraints` (нужно для `min_tier: deep`).
 */
export function validateFreeRouting(
  value: unknown,
  knownStages: ReadonlySet<string>,
  constraints: unknown,
  issues: Issues,
): FreeRouting {
  const path = "free_routing";
  const rules = defaultFreeRouting();
  if (value === null || value === undefined) {
    return rules;
  }
  if (!isRecord(value)) {
    issues.push({ path, message: "must be a mapping" });
    return rules;
  }
  rejectUnknown(
    value,
    ["enabled", "stages", "cooldown_minutes", "models"],
    path,
    issues,
  );
  let enabled = rules.enabled;
  if ("enabled" in value) {
    if (typeof value["enabled"] === "boolean") {
      enabled = value["enabled"];
    } else {
      issues.push({ path: at(path, "enabled"), message: "must be a boolean" });
    }
  }
  let minutes = rules.cooldown_minutes;
  if ("cooldown_minutes" in value) {
    const raw = value["cooldown_minutes"];
    if (
      typeof raw === "number" &&
      Number.isInteger(raw) &&
      raw >= MIN_COOLDOWN_MINUTES &&
      raw <= MAX_COOLDOWN_MINUTES
    ) {
      minutes = raw;
    } else {
      issues.push({
        path: at(path, "cooldown_minutes"),
        message: "must be an integer from 1 to 1440",
      });
    }
  }
  let stages = rules.stages;
  if ("stages" in value) {
    const raw = value["stages"];
    const stagesPath = at(path, "stages");
    if (!Array.isArray(raw)) {
      issues.push({
        path: stagesPath,
        message: "must be a list of stage keys",
      });
    } else {
      const deep = deepStages(constraints);
      raw.forEach((key: unknown, index) => {
        const itemPath = `${stagesPath}[${String(index)}]`;
        if (typeof key !== "string") {
          issues.push({ path: itemPath, message: "must be a string" });
        } else if (!knownStages.has(key)) {
          issues.push({
            path: itemPath,
            message: `unknown stage key "${key}"; the catalogue defines the known keys`,
          });
        } else if (NEVER_FREE_STAGES.includes(key)) {
          issues.push({
            path: itemPath,
            message: `stage "${key}" must not use free models`,
          });
        } else if (deep.has(key)) {
          issues.push({
            path: itemPath,
            message: `stage "${key}" has constraints min_tier deep and must not use free models`,
          });
        }
      });
      stages = raw as string[];
    }
  }
  const models =
    "models" in value
      ? validateFreeModels(value["models"], at(path, "models"), issues)
      : rules.models;
  return { enabled, stages, cooldown_minutes: minutes, models };
}

/**
 * EN: Checks `free_routing.models`: a non-empty list of distinct `opencode/*-free` ids; null on any issue.
 * RU: Проверяет `free_routing.models`: непустой список разных идентификаторов `opencode/*-free`; null при замечании.
 */
function validateFreeModels(
  raw: unknown,
  path: string,
  issues: Issues,
): readonly string[] | null {
  if (!Array.isArray(raw) || raw.length === 0) {
    issues.push({ path, message: "must be a non-empty list of model ids" });
    return null;
  }
  const before = issues.length;
  const seen = new Set<string>();
  raw.forEach((id: unknown, index) => {
    const itemPath = `${path}[${String(index)}]`;
    if (!checkModelId(id, itemPath, issues)) {
      return;
    }
    if (!id.startsWith("opencode/") || !id.endsWith("-free")) {
      issues.push({
        path: itemPath,
        message: `model "${id}" is not a free opencode model (opencode/*-free)`,
      });
    } else if (seen.has(id)) {
      issues.push({ path: itemPath, message: `duplicate model "${id}"` });
    }
    seen.add(id);
  });
  return issues.length === before ? (raw as string[]) : null;
}

// EN: Stage keys with `constraints.stages.<key>.min_tier: deep`.
// RU: Ключи стадий с `constraints.stages.<key>.min_tier: deep`.
function deepStages(constraints: unknown): Set<string> {
  const result = new Set<string>();
  if (!isRecord(constraints) || !isRecord(constraints["stages"])) {
    return result;
  }
  for (const [key, rule] of Object.entries(constraints["stages"])) {
    if (isRecord(rule) && rule["min_tier"] === "deep") {
      result.add(key);
    }
  }
  return result;
}
