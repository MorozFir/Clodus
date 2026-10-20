// EN: Overlap of `owned_paths` glob patterns: two patterns overlap when some path can match both. False positives
// EN: (an undecidable pair reported as overlapping) are allowed, false negatives are not.
// RU: Пересечение glob-шаблонов `owned_paths`: два шаблона пересекаются, если некоторый путь подходит под оба. Ложные
// RU: срабатывания (неразрешимая пара считается пересекающейся) допустимы, ложные пропуски - нет.
import { NotImplementedError } from "./errors.js";

/**
 * EN: The bolt side of an overlap check.
 * RU: Сторона болта в проверке пересечения.
 */
export interface OwnedPaths {
  readonly id: string;
  readonly intent: string;
  readonly unit: string;
  readonly ownedPaths: readonly string[];
}

/**
 * EN: The first conflicting pair of patterns: `a` of the first bolt, `b` of the second.
 * RU: Первая конфликтующая пара шаблонов: `a` первого болта, `b` второго.
 */
export interface Overlap {
  readonly a: string;
  readonly b: string;
}

/**
 * EN: True when some repository path matches both patterns. Braces are expanded, a trailing slash means the whole
 * EN: directory (`src/run/` is `src/run/**`), paths are case-sensitive (stub).
 * RU: True, если некоторый путь репозитория подходит под оба шаблона. Фигурные скобки раскрываются, завершающая косая
 * RU: черта означает весь каталог (`src/run/` - это `src/run/**`), пути чувствительны к регистру (заглушка).
 */
export function patternsOverlap(_a: string, _b: string): boolean {
  throw new NotImplementedError("patternsOverlap");
}

/**
 * EN: The first overlapping pair of patterns of two bolts (patterns of `a` in order, then patterns of `b` in order), or
 * EN: undefined. Implicit paths: the bolt directory `memory-bank/bolts/<id>/` is unique per bolt and never compared;
 * EN: the unit directory `memory-bank/intents/<intent>/units/<unit>/`, shared by the bolts of one unit, is excluded
 * EN: from the comparison (stub).
 * RU: Первая пересекающаяся пара шаблонов двух болтов (шаблоны `a` по порядку, затем шаблоны `b` по порядку) либо
 * RU: undefined. Неявные пути: каталог болта `memory-bank/bolts/<id>/` уникален для болта и никогда не сравнивается;
 * RU: каталог модуля `memory-bank/intents/<intent>/units/<unit>/`, общий для болтов одного модуля, исключается из
 * RU: сравнения (заглушка).
 */
export function boltsOverlap(
  _a: OwnedPaths,
  _b: OwnedPaths,
): Overlap | undefined {
  throw new NotImplementedError("boltsOverlap");
}

/**
 * EN: A validated `owned_paths` entry: absolute paths, `..` segments, a leading `:` or `-` are refused (exit 3) (stub).
 * RU: Проверенная запись `owned_paths`: абсолютные пути, сегменты `..`, ведущие `:` или `-` отклоняются (код 3)
 * RU: (заглушка).
 */
export function assertOwnedPath(_entry: string): string {
  throw new NotImplementedError("assertOwnedPath");
}
