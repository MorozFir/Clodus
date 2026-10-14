// EN: Coverage check that ties the catalogue to bolt types, skills and role definitions.
// RU: Проверка покрытия, связывающая каталог с типами болтов, навыками и определениями ролей.
import {
  notImplemented,
  type Catalogue,
  type CoverageResult,
} from "./types.js";

// EN: Fixed mapping table. Source id -> catalogue key. Source ids: `<path>#<stage name>` for a bolt type heading,
// EN: the repository-relative path for a skill file or a role definition.
// RU: Фиксированная таблица отображения. Идентификатор источника -> ключ каталога. Идентификаторы: `<path>#<имя стадии>`
// RU: для заголовка типа болта, путь от корня репозитория для файла навыка или определения роли.
export const STAGE_MAPPING: Readonly<Record<string, string>> = {};

// EN: Skill files that carry no stage (menus, listings, setup).
// RU: Файлы навыков без стадии (меню, списки, настройка).
export const NON_STAGE_SKILLS: readonly string[] = [];

export function checkCoverage(options: {
  readonly root: string;
  readonly catalogue: Catalogue;
}): CoverageResult {
  return notImplemented("checkCoverage", options);
}

export function formatCoverage(result: CoverageResult): string {
  return notImplemented("formatCoverage", result);
}
