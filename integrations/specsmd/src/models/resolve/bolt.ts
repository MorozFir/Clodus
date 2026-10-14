// EN: Reader of the `models` block of a parsed `bolt.md` frontmatter.
// RU: Чтение блока `models` из разобранного frontmatter файла `bolt.md`.
import { notImplemented } from "./errors.js";
import type { BoltModels } from "./types.js";

export interface ReadBoltModelsOptions {
  // EN: Stage keys of the catalogue; a pin stage outside the set is rejected.
  // RU: Ключи стадий каталога; стадия пина вне набора отвергается.
  readonly knownStages?: ReadonlySet<string>;
}

/**
 * EN: Level, source and pin of a bolt; a missing block is `medium` / `defaulted` without a pin.
 * RU: Уровень, источник и пин болта; отсутствующий блок дает `medium` / `defaulted` без пина.
 */
export function readBoltModels(
  frontmatter: unknown,
  options: ReadBoltModelsOptions = {},
): BoltModels {
  return notImplemented("readBoltModels", frontmatter, options);
}
