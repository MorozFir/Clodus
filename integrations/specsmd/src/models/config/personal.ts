// EN: Personal settings file `memory-bank/model-selection.local.yaml`.
// RU: Файл персональных настроек `memory-bank/model-selection.local.yaml`.
import {
  at,
  checkEnum,
  checkModelList,
  checkString,
  isRecord,
  readYaml,
  rejectUnknown,
  scanForbiddenKeys,
  scanSecretKeys,
  type Issues,
} from "./check.js";
import { ModelConfigError } from "./errors.js";
import { validateTierCandidates } from "./profiles.js";
import { EFFORTS, TIERS } from "./scales.js";
import { validateStages } from "./stages.js";
import type {
  ExecutorChoice,
  LoaderOptions,
  PersonalSettings,
} from "./types.js";

export const LOCAL_SCHEMA = "aidlc-models-local/v1";

const PROJECT_ONLY_KEYS = [
  "constraints",
  "prices",
  "on_unavailable",
  "default_client",
];
const EXECUTORS: readonly ExecutorChoice[] = ["auto", "orca", "subagent"];
const PROJECT_FILE = "memory-bank/model-selection.yaml";

/**
 * EN: Empty settings: no overrides, all models available.
 * RU: Пустые настройки: без переопределений, доступны все модели.
 */
export function emptyPersonalSettings(): PersonalSettings {
  return {
    available_models: null,
    unavailable_models: [],
    clients: {},
    tiers: {},
    stages: {},
  };
}

function validateClients(value: unknown, issues: Issues): void {
  if (!isRecord(value)) {
    issues.push({ path: "clients", message: "must be a mapping" });
    return;
  }
  for (const [name, override] of Object.entries(value)) {
    const path = at("clients", name);
    if (!isRecord(override)) {
      issues.push({ path, message: "must be a mapping" });
      continue;
    }
    rejectUnknown(override, ["tiers"], path, issues);
    const tiers = override["tiers"];
    if (tiers === undefined) {
      continue;
    }
    const tiersPath = at(path, "tiers");
    if (!isRecord(tiers)) {
      issues.push({ path: tiersPath, message: "must be a mapping of tiers" });
      continue;
    }
    rejectUnknown(tiers, TIERS, tiersPath, issues);
    for (const tier of TIERS) {
      if (tier in tiers) {
        validateTierCandidates(tiers[tier], at(tiersPath, tier), issues);
      }
    }
  }
}

function validateTierEfforts(value: unknown, issues: Issues): void {
  if (!isRecord(value)) {
    issues.push({ path: "tiers", message: "must be a mapping of tiers" });
    return;
  }
  rejectUnknown(value, TIERS, "tiers", issues);
  for (const [tier, entry] of Object.entries(value)) {
    const path = at("tiers", tier);
    if (!isRecord(entry)) {
      issues.push({ path, message: "must be a mapping" });
      continue;
    }
    rejectUnknown(entry, ["effort"], path, issues);
    if ("effort" in entry) {
      checkEnum(entry["effort"], EFFORTS, at(path, "effort"), issues);
    }
  }
}

/**
 * EN: Validates a parsed document; throws `ModelConfigError`. Project-only keys and secret-like keys are rejected.
 * RU: Проверяет разобранный документ; бросает `ModelConfigError`. Ключи только для проекта и секретоподобные отвергаются.
 */
export function validatePersonalSettings(
  value: unknown,
  file: string,
  options: LoaderOptions,
): PersonalSettings {
  if (value === null || value === undefined) {
    return emptyPersonalSettings();
  }
  const issues: Issues = [];
  scanForbiddenKeys(value, "", issues);
  scanSecretKeys(value, "", issues);
  if (issues.length > 0) {
    throw new ModelConfigError(file, issues);
  }
  if (!isRecord(value)) {
    throw new ModelConfigError(file, [
      { path: "", message: "the document must be a mapping" },
    ]);
  }
  for (const key of PROJECT_ONLY_KEYS) {
    if (key in value) {
      issues.push({
        path: key,
        message: `allowed only in ${PROJECT_FILE}, not in the personal file`,
      });
    }
  }
  rejectUnknown(
    value,
    [
      "schema",
      "client",
      "executor",
      "available_models",
      "unavailable_models",
      "clients",
      "tiers",
      "stages",
      ...PROJECT_ONLY_KEYS,
    ],
    "",
    issues,
  );
  if (value["schema"] !== LOCAL_SCHEMA) {
    issues.push({ path: "schema", message: `must be ${LOCAL_SCHEMA}` });
  }
  if ("client" in value) {
    checkString(value["client"], "client", issues);
  }
  if ("executor" in value) {
    checkEnum(value["executor"], EXECUTORS, "executor", issues);
  }
  const available = value["available_models"];
  const unavailable = value["unavailable_models"];
  const availableOk =
    available === undefined ||
    available === null ||
    checkModelList(available, "available_models", issues);
  const unavailableOk =
    unavailable === undefined ||
    checkModelList(unavailable, "unavailable_models", issues);
  if (
    availableOk &&
    unavailableOk &&
    Array.isArray(available) &&
    Array.isArray(unavailable)
  ) {
    for (const id of unavailable) {
      if (available.includes(id)) {
        issues.push({
          path: "unavailable_models",
          message: `model id "${id}" is in both available_models and unavailable_models`,
        });
      }
    }
  }
  if ("clients" in value) {
    validateClients(value["clients"], issues);
  }
  if ("tiers" in value) {
    validateTierEfforts(value["tiers"], issues);
  }
  if ("stages" in value) {
    validateStages(value["stages"], "stages", options.knownStages, issues);
  }
  if (issues.length > 0) {
    throw new ModelConfigError(file, issues);
  }
  const empty = emptyPersonalSettings();
  return {
    ...empty,
    ...(value["client"] === undefined
      ? {}
      : { client: value["client"] as string }),
    ...(value["executor"] === undefined
      ? {}
      : { executor: value["executor"] as ExecutorChoice }),
    available_models: (available ?? null) as string[] | null,
    unavailable_models: (unavailable ?? []) as string[],
    clients: (value["clients"] ?? empty.clients) as PersonalSettings["clients"],
    tiers: value["tiers"] ?? empty.tiers,
    stages: (value["stages"] ?? empty.stages) as PersonalSettings["stages"],
  };
}

/**
 * EN: Reads and validates the file; a missing file yields empty settings.
 * RU: Читает и проверяет файл; отсутствующий файл дает пустые настройки.
 */
export function loadPersonalSettings(
  path: string,
  options: LoaderOptions,
): PersonalSettings {
  const parsed = readYaml(path);
  if (parsed === undefined) {
    return emptyPersonalSettings();
  }
  return validatePersonalSettings(parsed.value, path, options);
}
