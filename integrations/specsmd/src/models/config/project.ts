// EN: Project rules file `memory-bank/model-selection.yaml`.
// RU: Файл правил проекта `memory-bank/model-selection.yaml`.
import {
  at,
  checkEnum,
  checkModelId,
  checkModelList,
  checkString,
  checkTier,
  isRecord,
  readYaml,
  rejectUnknown,
  scanForbiddenKeys,
  type Issues,
} from "./check.js";
import { ModelConfigError } from "./errors.js";
import { validateFreeRouting } from "./free-routing.js";
import { validateClientProfile } from "./profiles.js";
import { COMPLEXITIES, EFFORTS, compareTier, isTier } from "./scales.js";
import { validateStages } from "./stages.js";
import type {
  LoaderOptions,
  OnUnavailable,
  ProjectRules,
  StageRule,
} from "./types.js";

export const PROJECT_SCHEMA = "aidlc-models/v1";

const ON_UNAVAILABLE: readonly OnUnavailable[] = [
  "nearest-higher",
  "nearest-lower",
  "fail",
];

/**
 * EN: Empty rule set: no clients, stages, constraints or prices.
 * RU: Пустой набор правил: без клиентов, стадий, ограничений и цен.
 */
export function emptyProjectRules(): ProjectRules {
  return {
    clients: {},
    stages: {},
    constraints: { stages: {}, forbidden_models: [], allowed_models: null },
    prices: {},
  };
}

function validateConstraints(
  value: unknown,
  options: LoaderOptions,
  issues: Issues,
): void {
  const path = "constraints";
  if (!isRecord(value)) {
    issues.push({ path, message: "must be a mapping" });
    return;
  }
  rejectUnknown(
    value,
    ["stages", "forbidden_models", "allowed_models"],
    path,
    issues,
  );
  const stages = value["stages"];
  if (stages !== undefined) {
    const stagesPath = at(path, "stages");
    if (!isRecord(stages)) {
      issues.push({ path: stagesPath, message: "must be a mapping" });
    } else {
      for (const [stage, rule] of Object.entries(stages)) {
        const stagePath = at(stagesPath, stage);
        if (!options.knownStages.has(stage)) {
          issues.push({
            path: stagePath,
            message: `unknown stage key "${stage}"; the catalogue defines the known keys`,
          });
        }
        if (!isRecord(rule)) {
          issues.push({ path: stagePath, message: "must be a mapping" });
          continue;
        }
        rejectUnknown(rule, ["min_tier", "max_tier"], stagePath, issues);
        const min = rule["min_tier"];
        const max = rule["max_tier"];
        if (min !== undefined) {
          checkTier(min, at(stagePath, "min_tier"), issues);
        }
        if (max !== undefined) {
          checkTier(max, at(stagePath, "max_tier"), issues);
        }
        if (isTier(min) && isTier(max) && compareTier(min, max) > 0) {
          issues.push({
            path: stagePath,
            message: `stage "${stage}": min_tier ${min} is above max_tier ${max}`,
          });
        }
      }
    }
  }
  if (value["forbidden_models"] !== undefined) {
    checkModelList(
      value["forbidden_models"],
      at(path, "forbidden_models"),
      issues,
    );
  }
  const allowed = value["allowed_models"];
  if (allowed !== undefined && allowed !== null) {
    checkModelList(allowed, at(path, "allowed_models"), issues);
  }
}

// EN: Project map from bolt complexity to effort: any subset of the levels, values on the effort scale.
// RU: Карта проекта от сложности болта к усилию: любое подмножество уровней, значения из шкалы усилий.
function validateEffortByComplexity(value: unknown, issues: Issues): void {
  const path = "effort_by_complexity";
  if (!isRecord(value)) {
    issues.push({ path, message: "must be a mapping" });
    return;
  }
  rejectUnknown(value, COMPLEXITIES, path, issues);
  for (const complexity of COMPLEXITIES) {
    if (complexity in value) {
      checkEnum(value[complexity], EFFORTS, at(path, complexity), issues);
    }
  }
}

function validatePrices(value: unknown, issues: Issues): void {
  const path = "prices";
  if (!isRecord(value)) {
    issues.push({ path, message: "must be a mapping" });
    return;
  }
  for (const [id, price] of Object.entries(value)) {
    const pricePath = at(path, id);
    checkModelId(id, pricePath, issues);
    if (!isRecord(price)) {
      issues.push({ path: pricePath, message: "must be a mapping" });
      continue;
    }
    rejectUnknown(price, ["input", "output"], pricePath, issues);
    for (const side of ["input", "output"]) {
      const amount = price[side];
      if (
        typeof amount !== "number" ||
        !Number.isFinite(amount) ||
        amount < 0
      ) {
        issues.push({
          path: at(pricePath, side),
          message: "must be a number greater than or equal to 0",
        });
      }
    }
  }
}

/**
 * EN: Validates a parsed document; throws `ModelConfigError` naming `file`, key paths and allowed values.
 * RU: Проверяет разобранный документ; бросает `ModelConfigError` с именем `file`, путями ключей и допустимыми значениями.
 */
export function validateProjectRules(
  value: unknown,
  file: string,
  options: LoaderOptions,
): ProjectRules {
  if (value === null || value === undefined) {
    return emptyProjectRules();
  }
  const issues: Issues = [];
  scanForbiddenKeys(value, "", issues);
  if (issues.length > 0) {
    throw new ModelConfigError(file, issues);
  }
  if (!isRecord(value)) {
    throw new ModelConfigError(file, [
      { path: "", message: "the document must be a mapping" },
    ]);
  }
  rejectUnknown(
    value,
    [
      "schema",
      "default_client",
      "on_unavailable",
      "discovery",
      "effort_by_complexity",
      "free_routing",
      "clients",
      "stages",
      "constraints",
      "prices",
    ],
    "",
    issues,
  );
  if (value["schema"] !== PROJECT_SCHEMA) {
    issues.push({ path: "schema", message: `must be ${PROJECT_SCHEMA}` });
  }
  if ("default_client" in value) {
    checkString(value["default_client"], "default_client", issues);
  }
  if ("on_unavailable" in value) {
    checkEnum(
      value["on_unavailable"],
      ON_UNAVAILABLE,
      "on_unavailable",
      issues,
    );
  }
  if ("discovery" in value) {
    const discovery = value["discovery"];
    if (!isRecord(discovery)) {
      issues.push({ path: "discovery", message: "must be a mapping" });
    } else {
      rejectUnknown(discovery, ["max_age_days"], "discovery", issues);
      const age = discovery["max_age_days"];
      if (typeof age !== "number" || !Number.isInteger(age) || age < 1) {
        issues.push({
          path: "discovery.max_age_days",
          message: "must be an integer greater than or equal to 1",
        });
      }
    }
  }
  if ("effort_by_complexity" in value) {
    validateEffortByComplexity(value["effort_by_complexity"], issues);
  }
  if ("clients" in value) {
    const clients = value["clients"];
    if (!isRecord(clients)) {
      issues.push({ path: "clients", message: "must be a mapping" });
    } else {
      for (const [name, profile] of Object.entries(clients)) {
        issues.push(...validateClientProfile(profile, at("clients", name)));
      }
    }
  }
  if ("stages" in value) {
    validateStages(value["stages"], "stages", options.knownStages, issues);
  }
  if ("constraints" in value) {
    validateConstraints(value["constraints"], options, issues);
  }
  if ("prices" in value) {
    validatePrices(value["prices"], issues);
  }
  const freeRouting =
    "free_routing" in value
      ? validateFreeRouting(
          value["free_routing"],
          options.knownStages,
          value["constraints"],
          issues,
        )
      : undefined;
  if (issues.length > 0) {
    throw new ModelConfigError(file, issues);
  }
  const empty = emptyProjectRules();
  const constraints = (value["constraints"] ?? {}) as Partial<
    ProjectRules["constraints"]
  >;
  return {
    ...empty,
    ...(value["default_client"] === undefined
      ? {}
      : { default_client: value["default_client"] as string }),
    ...(value["on_unavailable"] === undefined
      ? {}
      : { on_unavailable: value["on_unavailable"] as OnUnavailable }),
    ...(value["discovery"] === undefined
      ? {}
      : { discovery: value["discovery"] as { max_age_days: number } }),
    ...(value["effort_by_complexity"] === undefined
      ? {}
      : {
          effort_by_complexity: value["effort_by_complexity"] as NonNullable<
            ProjectRules["effort_by_complexity"]
          >,
        }),
    ...(freeRouting === undefined ? {} : { free_routing: freeRouting }),
    clients: (value["clients"] ?? empty.clients) as ProjectRules["clients"],
    stages: (value["stages"] ?? empty.stages) as Record<string, StageRule>,
    constraints: {
      stages: constraints.stages ?? empty.constraints.stages,
      forbidden_models:
        constraints.forbidden_models ?? empty.constraints.forbidden_models,
      allowed_models: constraints.allowed_models ?? null,
    },
    prices: (value["prices"] ?? empty.prices) as ProjectRules["prices"],
  };
}

/**
 * EN: Reads and validates the file; a missing file yields the empty rule set; a YAML syntax error is a
 * EN: `ModelConfigError` with line and column.
 * RU: Читает и проверяет файл; отсутствующий файл дает пустой набор правил; синтаксическая ошибка YAML - это
 * RU: `ModelConfigError` со строкой и столбцом.
 */
export function loadProjectRules(
  path: string,
  options: LoaderOptions,
): ProjectRules {
  const parsed = readYaml(path);
  if (parsed === undefined) {
    return emptyProjectRules();
  }
  return validateProjectRules(parsed.value, path, options);
}
