// EN: Loader and validator of the built-in stage catalogue `.specsmd/aidlc/model-catalog.yaml`.
// RU: Загрузчик и проверка встроенного каталога стадий `.specsmd/aidlc/model-catalog.yaml`.
import type { Complexity } from "../config/scales.js";
import { notImplemented, type Catalogue, type StageDefault } from "./types.js";

export const CATALOGUE_SCHEMA = "aidlc-models-catalog/v1";

// EN: Repository-relative path of the catalogue.
// RU: Путь каталога относительно корня репозитория.
export const CATALOGUE_PATH = ".specsmd/aidlc/model-catalog.yaml";

// EN: `<phase>.<stage>` or `<phase>.<scope>.<stage>`, lower-case kebab segments (placeholder: matches nothing).
// RU: `<phase>.<stage>` или `<phase>.<scope>.<stage>`, сегменты в нижнем регистре через дефис (заглушка: ничего не совпадает).
export const STAGE_KEY_PATTERN: RegExp = /(?!)/;

export function validateCatalogue(value: unknown, file: string): Catalogue {
  return notImplemented("validateCatalogue", value, file);
}

export function loadCatalogue(path: string): Catalogue {
  return notImplemented("loadCatalogue", path);
}

export function loadBuiltinCatalogue(root: string): Catalogue {
  return notImplemented("loadBuiltinCatalogue", root);
}

export function catalogueStageKeys(catalogue: Catalogue): ReadonlySet<string> {
  return notImplemented("catalogueStageKeys", catalogue);
}

export function stageDefault(
  catalogue: Catalogue,
  stage: string,
  complexity: Complexity,
): StageDefault | null {
  return notImplemented("stageDefault", catalogue, stage, complexity);
}
