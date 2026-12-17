// EN: Client descriptors and client profiles: validation, effort mapping and layer merge.
// RU: Описания клиентов и профили клиентов: проверка, отображение усилий и слияние слоев.
import {
  MODEL_ID_PATTERN,
  at,
  checkEnum,
  checkModelId,
  checkModelList,
  checkString,
  isRecord,
  rejectUnknown,
  type Issues,
} from "./check.js";
import type { ConfigIssue } from "./errors.js";
import { EFFORTS, FREE_TIER, TIERS, isEffort, type Effort } from "./scales.js";
import type {
  ClientDescriptor,
  ClientProfile,
  EffectiveProfile,
  EffortMap,
  PersonalClientOverride,
  TierCandidates,
} from "./types.js";

export { MODEL_ID_PATTERN };

const MODEL_DATA_KEYS = ["models", "tiers", "effort"];

function checkStringList(
  value: unknown,
  path: string,
  issues: Issues,
  nonEmpty: boolean,
): void {
  if (
    !Array.isArray(value) ||
    (nonEmpty && value.length === 0) ||
    value.some((item) => typeof item !== "string" || item === "")
  ) {
    issues.push({ path, message: "must be a list of non-empty strings" });
  }
}

/**
 * EN: Issues of a catalogue descriptor; `models`, `tiers` and `effort` keys are rejected. `path` prefixes issue paths.
 * RU: Замечания к описанию клиента из каталога; ключи `models`, `tiers` и `effort` отвергаются. `path` - префикс путей.
 */
export function validateClientDescriptor(
  value: unknown,
  path: string,
): ConfigIssue[] {
  const issues: Issues = [];
  if (!isRecord(value)) {
    return [{ path, message: "must be a mapping" }];
  }
  for (const key of MODEL_DATA_KEYS) {
    if (key in value) {
      issues.push({
        path: at(path, key),
        message:
          "model data is allowed only in the project and personal layers, not in the catalogue",
      });
    }
  }
  const known = [
    "executor_kinds",
    "orca_agent",
    "native_model_kind",
    "list_command",
    "probe_command",
    "list_filter",
    "list_tier",
    "probe_format",
  ];
  rejectUnknown(value, [...known, ...MODEL_DATA_KEYS], path, issues);
  checkStringList(
    value["executor_kinds"],
    at(path, "executor_kinds"),
    issues,
    true,
  );
  for (const key of ["orca_agent", "native_model_kind"]) {
    if (key in value) {
      checkString(value[key], at(path, key), issues);
    }
  }
  if (value["list_command"] !== null) {
    checkStringList(
      value["list_command"],
      at(path, "list_command"),
      issues,
      true,
    );
  }
  if ("probe_command" in value) {
    checkStringList(
      value["probe_command"],
      at(path, "probe_command"),
      issues,
      true,
    );
  }
  if ("list_filter" in value) {
    const filter = value["list_filter"];
    checkString(filter, at(path, "list_filter"), issues);
    if (typeof filter === "string") {
      try {
        new RegExp(filter);
      } catch {
        issues.push({
          path: at(path, "list_filter"),
          message: "must be a valid regular expression",
        });
      }
    }
  }
  if ("list_tier" in value) {
    checkEnum(
      value["list_tier"],
      [...TIERS, FREE_TIER],
      at(path, "list_tier"),
      issues,
    );
  }
  if ("probe_format" in value) {
    checkEnum(
      value["probe_format"],
      ["json-events"],
      at(path, "probe_format"),
      issues,
    );
  }
  return issues;
}

/**
 * EN: Issues of one tier entry (`models` list and `unsupported` flag): candidates or `unsupported: true` are required.
 * RU: Замечания к записи уровня (список `models` и флаг `unsupported`): нужны кандидаты или `unsupported: true`.
 */
export function validateTierCandidates(
  value: unknown,
  path: string,
  issues: Issues,
): void {
  if (!isRecord(value)) {
    issues.push({ path, message: "must be a mapping" });
    return;
  }
  rejectUnknown(value, ["models", "unsupported"], path, issues);
  const unsupported = value["unsupported"];
  if (unsupported !== undefined && typeof unsupported !== "boolean") {
    issues.push({
      path: at(path, "unsupported"),
      message: "must be a boolean",
    });
  }
  const models = value["models"];
  if (models === undefined) {
    if (unsupported !== true) {
      issues.push({
        path,
        message: "needs a models list or unsupported: true",
      });
    }
    return;
  }
  if (checkModelList(models, at(path, "models"), issues)) {
    if (models.length === 0 && unsupported !== true) {
      issues.push({
        path: at(path, "models"),
        message: "is empty; list candidates or mark the tier unsupported: true",
      });
    }
  }
}

function validateEffortMap(value: unknown, path: string, issues: Issues): void {
  if (!isRecord(value)) {
    issues.push({ path, message: "must be a mapping" });
    return;
  }
  rejectUnknown(value, EFFORTS, path, issues);
  for (const [key, item] of Object.entries(value)) {
    if (isEffort(key)) {
      checkString(item, at(path, key), issues);
    }
  }
}

function validateProvenance(
  value: unknown,
  path: string,
  issues: Issues,
): void {
  if (!isRecord(value)) {
    issues.push({ path, message: "must be a mapping" });
    return;
  }
  for (const [id, entry] of Object.entries(value)) {
    const entryPath = at(path, id);
    checkModelId(id, entryPath, issues);
    if (!isRecord(entry)) {
      issues.push({ path: entryPath, message: "must be a mapping" });
      continue;
    }
    rejectUnknown(entry, ["source", "probe", "effort"], entryPath, issues);
    for (const key of ["source", "probe"]) {
      if (key in entry) {
        checkString(entry[key], at(entryPath, key), issues);
      }
    }
    const effort = entry["effort"];
    if (effort !== undefined) {
      if (Array.isArray(effort)) {
        for (const [index, level] of effort.entries()) {
          checkEnum(
            level,
            EFFORTS,
            `${at(entryPath, "effort")}[${String(index)}]`,
            issues,
          );
        }
      } else {
        issues.push({
          path: at(entryPath, "effort"),
          message: "must be a list",
        });
      }
    }
  }
}

/**
 * EN: Issues of a client profile: tier names, model id pattern (issue names the id), duplicates inside one tier,
 * EN: every tier needs candidates or `unsupported: true`.
 * RU: Замечания к профилю клиента: имена уровней, шаблон идентификатора модели (замечание называет идентификатор),
 * RU: дубликаты внутри уровня, каждый уровень требует кандидатов или `unsupported: true`.
 */
export function validateClientProfile(
  value: unknown,
  path: string,
): ConfigIssue[] {
  const issues: Issues = [];
  if (!isRecord(value)) {
    return [{ path, message: "must be a mapping" }];
  }
  rejectUnknown(
    value,
    ["discovered_at", "tiers", "effort", "models"],
    path,
    issues,
  );
  if ("discovered_at" in value) {
    checkString(value["discovered_at"], at(path, "discovered_at"), issues);
  }
  const tiersPath = at(path, "tiers");
  const tiers = value["tiers"];
  if (!isRecord(tiers)) {
    issues.push({ path: tiersPath, message: "must be a mapping of tiers" });
  } else {
    rejectUnknown(tiers, [...TIERS, FREE_TIER], tiersPath, issues);
    if (FREE_TIER in tiers) {
      validateTierCandidates(
        tiers[FREE_TIER],
        at(tiersPath, FREE_TIER),
        issues,
      );
    }
    for (const tier of TIERS) {
      if (tier in tiers) {
        validateTierCandidates(tiers[tier], at(tiersPath, tier), issues);
      } else if (!(FREE_TIER in tiers)) {
        issues.push({
          path: at(tiersPath, tier),
          message:
            "missing; list candidates or mark the tier unsupported: true",
        });
      }
    }
  }
  if ("effort" in value) {
    validateEffortMap(value["effort"], at(path, "effort"), issues);
  }
  if ("models" in value) {
    validateProvenance(value["models"], at(path, "models"), issues);
  }
  return issues;
}

/**
 * EN: Client-specific effort string, or `null` when the profile has no effort map or no entry.
 * RU: Строка усилия клиента или `null`, если у профиля нет карты усилий или записи.
 */
export function mapEffort(
  profile: { readonly effort?: EffortMap },
  effort: Effort,
): string | null {
  return profile.effort?.[effort] ?? null;
}

/**
 * EN: Effort of the explicit list `supported` nearest to `effort` on the effort scale; `effort` itself when the list
 * EN: holds it or is empty. On equal distance the higher level wins unless `preferLower` is set.
 * RU: Усилие из явного списка `supported`, ближайшее к `effort` по шкале усилий; сам `effort`, если список его содержит
 * RU: или пуст. При равном расстоянии побеждает более высокий уровень, если не задан `preferLower`.
 */
export function nearestEffort(
  supported: readonly Effort[],
  effort: Effort,
  preferLower = false,
): Effort {
  if (supported.length === 0 || supported.includes(effort)) {
    return effort;
  }
  const index = EFFORTS.indexOf(effort);
  const distance = (level: Effort): number =>
    Math.abs(EFFORTS.indexOf(level) - index);
  return supported.reduce((best, level) => {
    const delta = distance(level) - distance(best);
    if (delta !== 0) {
      return delta < 0 ? level : best;
    }
    const higher = EFFORTS.indexOf(level) > EFFORTS.indexOf(best);
    return higher !== preferLower ? level : best;
  });
}

/**
 * EN: Effort the client supports that is nearest to `effort` on the effort scale; `effort` itself when the profile
 * EN: maps it or has no non-empty effort map. On equal distance the higher level wins unless `preferLower` is set.
 * RU: Поддерживаемое клиентом усилие, ближайшее к `effort` по шкале усилий; сам `effort`, если профиль его отображает
 * RU: или не имеет непустой карты усилий. При равном расстоянии побеждает более высокий уровень, если не задан
 * RU: `preferLower`.
 */
export function nearestSupportedEffort(
  profile: { readonly effort?: EffortMap },
  effort: Effort,
  preferLower = false,
): Effort {
  const map = profile.effort;
  if (map === undefined) {
    return effort;
  }
  const supported = EFFORTS.filter(
    (level) => Object.hasOwn(map, level) && typeof map[level] === "string",
  );
  return nearestEffort(supported, effort, preferLower);
}

/**
 * EN: Effective profile: descriptor fields, tiers of the project profile, replaced tier by tier by the personal override.
 * RU: Эффективный профиль: поля описания, уровни профиля проекта, заменяемые по уровням персональным переопределением.
 */
export function mergeProfiles(
  descriptor: ClientDescriptor,
  project?: ClientProfile,
  personal?: PersonalClientOverride,
): EffectiveProfile {
  const tiers: Partial<Record<(typeof TIERS)[number], TierCandidates>> = {};
  for (const tier of TIERS) {
    const candidates = personal?.tiers?.[tier] ?? project?.tiers[tier];
    if (candidates !== undefined) {
      tiers[tier] = structuredClone<TierCandidates>(candidates);
    }
  }
  const effort = project?.effort;
  return {
    ...structuredClone(descriptor),
    tiers,
    ...(effort === undefined ? {} : { effort: { ...effort } }),
  };
}
