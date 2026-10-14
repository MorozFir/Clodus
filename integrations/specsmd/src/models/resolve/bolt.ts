// EN: Reader of the `models` block of a parsed `bolt.md` frontmatter.
// RU: Чтение блока `models` из разобранного frontmatter файла `bolt.md`.
import {
  at,
  atIndex,
  checkEnum,
  checkModelId,
  checkTier,
  isRecord,
  rejectUnknown,
  type Issues,
  type Json,
} from "../config/check.js";
import { ModelConfigError } from "../config/errors.js";
import { EFFORTS, isComplexity } from "../config/scales.js";
import type { BoltModels, ComplexitySource, Pin } from "./types.js";

export interface ReadBoltModelsOptions {
  // EN: Stage keys of the catalogue; a pin stage outside the set is rejected.
  // RU: Ключи стадий каталога; стадия пина вне набора отвергается.
  readonly knownStages?: ReadonlySet<string>;
}

const FILE = "bolt.md";
const SOURCES: readonly ComplexitySource[] = [
  "rubric",
  "override",
  "defaulted",
];
const DEFAULTED: BoltModels["complexity"] = {
  level: "medium",
  source: "defaulted",
};

// EN: Stored level and source of `models.complexity`; a missing block is the default.
// RU: Сохраненные уровень и источник из `models.complexity`; отсутствующий блок дает значение по умолчанию.
function readComplexity(
  value: unknown,
  issues: Issues,
): BoltModels["complexity"] {
  const path = "models.complexity";
  if (value === undefined || value === null) {
    return DEFAULTED;
  }
  if (!isRecord(value)) {
    issues.push({ path, message: "must be a mapping" });
    return DEFAULTED;
  }
  const level = value["level"];
  const source = value["source"];
  const levelOk = isComplexity(level);
  const sourceOk = checkEnum(source, SOURCES, at(path, "source"), issues);
  if (!levelOk) {
    issues.push({
      path: at(path, "level"),
      message: "must be one of: low, medium, high",
    });
  }
  return levelOk && sourceOk
    ? { level, source: source as ComplexitySource }
    : DEFAULTED;
}

// EN: Validates `models.pin`: a tier or a model, optional effort and stage list.
// RU: Проверяет `models.pin`: уровень или модель, необязательные усилие и список стадий.
function readPin(
  value: unknown,
  known: ReadonlySet<string> | undefined,
  issues: Issues,
): Pin | null {
  const path = "models.pin";
  if (value === undefined || value === null) {
    return null;
  }
  if (!isRecord(value)) {
    issues.push({ path, message: "must be a mapping" });
    return null;
  }
  const before = issues.length;
  rejectUnknown(value, ["tier", "model", "effort", "stages"], path, issues);
  if (!("tier" in value) && !("model" in value)) {
    issues.push({ path, message: "must set tier or model" });
  }
  if ("tier" in value) {
    checkTier(value["tier"], at(path, "tier"), issues);
  }
  if ("effort" in value) {
    checkEnum(value["effort"], EFFORTS, at(path, "effort"), issues);
  }
  if (
    "model" in value &&
    checkModelId(value["model"], at(path, "model"), issues) &&
    value["model"].startsWith("-")
  ) {
    issues.push({
      path: at(path, "model"),
      message: "model id must not start with a dash",
    });
  }
  if ("stages" in value) {
    readPinStages(value["stages"], known, issues);
  }
  return issues.length === before ? value : null;
}

function readPinStages(
  value: unknown,
  known: ReadonlySet<string> | undefined,
  issues: Issues,
): void {
  const path = "models.pin.stages";
  if (!Array.isArray(value)) {
    issues.push({ path, message: "must be a list of stage keys" });
    return;
  }
  if (value.length === 0) {
    issues.push({ path, message: "must list at least one stage key" });
  }
  for (const [index, stage] of value.entries()) {
    if (
      typeof stage !== "string" ||
      (known !== undefined && !known.has(stage))
    ) {
      issues.push({
        path: atIndex(path, index),
        message: `unknown stage key ${JSON.stringify(stage)}; the catalogue defines the known keys`,
      });
    }
  }
}

/**
 * EN: Level, source and pin of a bolt; a missing block is `medium` / `defaulted` without a pin.
 * RU: Уровень, источник и пин болта; отсутствующий блок дает `medium` / `defaulted` без пина.
 */
export function readBoltModels(
  frontmatter: unknown,
  options: ReadBoltModelsOptions = {},
): BoltModels {
  const block: unknown = isRecord(frontmatter)
    ? frontmatter["models"]
    : undefined;
  const issues: Issues = [];
  if (block !== undefined && block !== null && !isRecord(block)) {
    issues.push({ path: "models", message: "must be a mapping" });
    throw new ModelConfigError(FILE, issues);
  }
  const models: Json | undefined = isRecord(block) ? block : undefined;
  const complexity = readComplexity(models?.["complexity"], issues);
  const pin = readPin(models?.["pin"], options.knownStages, issues);
  if (issues.length > 0) {
    throw new ModelConfigError(FILE, issues);
  }
  return { complexity, pin };
}
