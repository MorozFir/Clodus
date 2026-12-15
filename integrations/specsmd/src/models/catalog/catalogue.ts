// EN: Loader and validator of the built-in stage catalogue `.specsmd/aidlc/model-catalog.yaml`.
// RU: Загрузчик и проверка встроенного каталога стадий `.specsmd/aidlc/model-catalog.yaml`.
import { join } from "node:path";
import {
  at,
  checkEnum,
  checkTier,
  isRecord,
  readYaml,
  rejectUnknown,
  scanForbiddenKeys,
  type Issues,
  type Json,
} from "../config/check.js";
import { ModelConfigError } from "../config/errors.js";
import { validateClientDescriptor } from "../config/profiles.js";
import { COMPLEXITIES, EFFORTS, TIERS } from "../config/scales.js";
import type { Complexity } from "../config/scales.js";
import {
  readCustomVerifiers,
  type CustomVerifier,
} from "../../gate/verifiers/registry.js";
import type { Catalogue, StageDefault, StageEntry } from "./types.js";

export const CATALOGUE_SCHEMA = "aidlc-models-catalog/v1";

// EN: Repository-relative path of the catalogue.
// RU: Путь каталога относительно корня репозитория.
export const CATALOGUE_PATH = ".specsmd/aidlc/model-catalog.yaml";

// EN: `<phase>.<stage>` or `<phase>.<scope>.<stage>`, lower-case kebab segments.
// RU: `<phase>.<stage>` или `<phase>.<scope>.<stage>`, сегменты в нижнем регистре через дефис.
const SEGMENT = "[a-z][a-z0-9]*(?:-[a-z0-9]+)*";
export const STAGE_KEY_PATTERN: RegExp = new RegExp(
  `^${SEGMENT}(?:\\.${SEGMENT}){1,2}$`,
);

const ENTRY_KEYS = ["tier", "by_complexity", "effort", "interactive"];

function validateEntry(entry: unknown, path: string, issues: Issues): void {
  if (!isRecord(entry)) {
    issues.push({ path, message: "must be a mapping" });
    return;
  }
  rejectUnknown(entry, ENTRY_KEYS, path, issues);
  const hasTier = "tier" in entry;
  const hasMap = "by_complexity" in entry;
  if (hasTier === hasMap) {
    issues.push({
      path,
      message: "exactly one of tier and by_complexity is required",
    });
  }
  if (hasTier) {
    checkTier(entry["tier"], at(path, "tier"), issues);
  }
  if (hasMap) {
    const mapPath = at(path, "by_complexity");
    const map = entry["by_complexity"];
    if (isRecord(map)) {
      rejectUnknown(map, COMPLEXITIES, mapPath, issues);
      for (const complexity of COMPLEXITIES) {
        checkTier(map[complexity], at(mapPath, complexity), issues);
      }
    } else {
      issues.push({ path: mapPath, message: "must be a mapping" });
    }
  }
  if ("effort" in entry) {
    checkEnum(entry["effort"], EFFORTS, at(path, "effort"), issues);
  }
  if ("interactive" in entry && typeof entry["interactive"] !== "boolean") {
    issues.push({
      path: at(path, "interactive"),
      message: "must be a boolean",
    });
  }
}

function validateTierEffort(value: unknown, issues: Issues): void {
  if (!isRecord(value)) {
    issues.push({ path: "tier_effort", message: "must be a mapping" });
    return;
  }
  rejectUnknown(value, TIERS, "tier_effort", issues);
  for (const tier of TIERS) {
    checkEnum(value[tier], EFFORTS, at("tier_effort", tier), issues);
  }
}

// EN: The optional catalogue map from bolt complexity to effort: every level, values on the effort scale.
// RU: Необязательная карта каталога от сложности болта к усилию: все уровни, значения из шкалы усилий.
function validateEffortByComplexity(value: unknown, issues: Issues): void {
  const path = "effort_by_complexity";
  if (!isRecord(value)) {
    issues.push({ path, message: "must be a mapping" });
    return;
  }
  rejectUnknown(value, COMPLEXITIES, path, issues);
  for (const complexity of COMPLEXITIES) {
    checkEnum(value[complexity], EFFORTS, at(path, complexity), issues);
  }
}

function validateSections(value: Json, issues: Issues): void {
  validateTierEffort(value["tier_effort"], issues);
  if ("effort_by_complexity" in value) {
    validateEffortByComplexity(value["effort_by_complexity"], issues);
  }
  const clients = value["clients"];
  if (isRecord(clients)) {
    for (const [name, descriptor] of Object.entries(clients)) {
      issues.push(...validateClientDescriptor(descriptor, at("clients", name)));
    }
  } else {
    issues.push({ path: "clients", message: "must be a mapping" });
  }
  const stages = value["stages"];
  if (isRecord(stages)) {
    for (const [key, entry] of Object.entries(stages)) {
      const path = at("stages", key);
      if (!STAGE_KEY_PATTERN.test(key)) {
        issues.push({
          path,
          message: `stage key "${key}" must have the form <phase>.<stage> or <phase>.<scope>.<stage> in lower-case kebab segments`,
        });
      }
      validateEntry(entry, path, issues);
    }
  } else {
    issues.push({ path: "stages", message: "must be a mapping" });
  }
}

/**
 * EN: Validates a parsed catalogue and returns it typed; every issue is reported in one `ModelConfigError`.
 * RU: Проверяет разобранный каталог и возвращает его с типами; все замечания собраны в одной `ModelConfigError`.
 */
export function validateCatalogue(value: unknown, file: string): Catalogue {
  const issues: Issues = [];
  if (!isRecord(value)) {
    throw new ModelConfigError(file, [
      { path: "", message: "must be a mapping" },
    ]);
  }
  scanForbiddenKeys(value, "", issues);
  rejectUnknown(
    value,
    ["schema", "tier_effort", "effort_by_complexity", "clients", "stages"],
    "",
    issues,
  );
  if (value["schema"] !== CATALOGUE_SCHEMA) {
    issues.push({
      path: "schema",
      message: `must be "${CATALOGUE_SCHEMA}"`,
    });
  }
  validateSections(value, issues);
  if (issues.length > 0) {
    throw new ModelConfigError(file, issues);
  }
  return value as unknown as Catalogue;
}

/**
 * EN: Reads and validates a catalogue file; the catalogue is shipped, so a missing file is an error.
 * RU: Читает и проверяет файл каталога; каталог поставляется с продуктом, поэтому отсутствие файла - ошибка.
 */
export function loadCatalogue(path: string): Catalogue {
  const parsed = readYaml(path);
  if (parsed === undefined) {
    throw new ModelConfigError(path, [
      { path: "", message: "catalogue file not found" },
    ]);
  }
  return validateCatalogue(parsed.value, path);
}

// EN: Default of the stage of a custom verifier role.
// RU: Значение по умолчанию стадии пользовательской роли верификатора.
const CUSTOM_VERIFIER_DEFAULT: StageEntry = { tier: "standard" };

/**
 * EN: Stage key of a custom verifier role.
 * RU: Ключ стадии пользовательской роли верификатора.
 */
export function customVerifierStage(id: string): string {
  return `verify.${id}`;
}

/**
 * EN: The catalogue with one stage `verify.<id>` (default tier standard) per custom verifier of the project registry; a
 * EN: stage the catalogue already declares is kept.
 * RU: Каталог с одной стадией `verify.<id>` (уровень standard по умолчанию) на каждый пользовательский верификатор реестра
 * RU: проекта; стадия, уже объявленная в каталоге, сохраняется.
 */
export function withCustomVerifierStages(
  catalogue: Catalogue,
  custom: readonly CustomVerifier[],
): Catalogue {
  if (custom.length === 0) {
    return catalogue;
  }
  const stages: Record<string, StageEntry> = { ...catalogue.stages };
  for (const entry of custom) {
    const key = customVerifierStage(entry.id);
    if (!Object.hasOwn(stages, key)) {
      stages[key] = CUSTOM_VERIFIER_DEFAULT;
    }
  }
  return { ...catalogue, stages };
}

export function loadBuiltinCatalogue(root: string): Catalogue {
  return withCustomVerifierStages(
    loadCatalogue(join(root, CATALOGUE_PATH)),
    readCustomVerifiers(root),
  );
}

/**
 * EN: Stage keys of the catalogue: the `knownStages` input of the project and personal loaders.
 * RU: Ключи стадий каталога: вход `knownStages` загрузчиков слоев проекта и пользователя.
 */
export function catalogueStageKeys(catalogue: Catalogue): ReadonlySet<string> {
  return new Set(Object.keys(catalogue.stages));
}

/**
 * EN: Default tier, effort and interactive flag of a stage at a complexity; `null` for an unknown stage.
 * EN: Effort: the declared effort of the entry, else `effort_by_complexity[complexity]`, else `tier_effort[tier]`.
 * RU: Уровень, усилие и признак interactive стадии по умолчанию при сложности; `null` для неизвестной стадии.
 * RU: Усилие: объявленное усилие записи, иначе `effort_by_complexity[complexity]`, иначе `tier_effort[tier]`.
 */
export function stageDefault(
  catalogue: Catalogue,
  stage: string,
  complexity: Complexity,
): StageDefault | null {
  const entry: StageEntry | undefined = Object.hasOwn(catalogue.stages, stage)
    ? catalogue.stages[stage]
    : undefined;
  const tier = entry?.tier ?? entry?.by_complexity?.[complexity];
  if (entry === undefined || tier === undefined) {
    return null;
  }
  return {
    tier,
    effort:
      entry.effort ??
      catalogue.effort_by_complexity?.[complexity] ??
      catalogue.tier_effort[tier],
    interactive: entry.interactive ?? false,
  };
}
