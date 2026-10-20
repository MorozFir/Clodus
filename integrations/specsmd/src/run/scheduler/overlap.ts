// EN: Overlap of `owned_paths` glob patterns: two patterns overlap when some path can match both. False positives
// EN: (an undecidable pair reported as overlapping) are allowed, false negatives are not.
// RU: Пересечение glob-шаблонов `owned_paths`: два шаблона пересекаются, если некоторый путь подходит под оба. Ложные
// RU: срабатывания (неразрешимая пара считается пересекающейся) допустимы, ложные пропуски - нет.
import { expandBraces } from "../../shared/glob.js";
import { RefusalError } from "./errors.js";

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

// EN: One element of a brace-free pattern, mirroring the translation of `src/shared/glob.ts` to a regular expression.
// RU: Один элемент шаблона без фигурных скобок, повторяющий перевод `src/shared/glob.ts` в регулярное выражение.
type Token =
  | { readonly kind: "literal"; readonly char: string }
  // EN: `?`: one character other than `/`. RU: `?`: один символ, кроме `/`.
  | { readonly kind: "one" }
  // EN: `*`: any run of characters other than `/`. RU: `*`: любая последовательность символов, кроме `/`.
  | { readonly kind: "star" }
  // EN: `**/` at a segment start: any number of whole segments. RU: `**/` в начале сегмента: любое число целых сегментов.
  | { readonly kind: "dirs" }
  // EN: `**` ending a pattern: anything; after a directory at least one character. RU: `**` в конце шаблона: что угодно;
  // RU: после каталога - минимум один символ.
  | { readonly kind: "rest"; readonly nonEmpty: boolean };

function tokenize(pattern: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < pattern.length) {
    const char = pattern.charAt(i);
    if (char === "\\") {
      tokens.push({ kind: "literal", char: pattern.charAt(i + 1) });
      i += 2;
    } else if (char === "*") {
      let stars = 1;
      while (pattern.charAt(i + stars) === "*") {
        stars += 1;
      }
      const atSegmentStart = i === 0 || pattern.charAt(i - 1) === "/";
      const next = pattern.charAt(i + stars);
      if (stars >= 2 && atSegmentStart && next === "/") {
        tokens.push({ kind: "dirs" });
        i += stars + 1;
      } else if (stars >= 2 && atSegmentStart && next === "") {
        tokens.push({ kind: "rest", nonEmpty: i !== 0 });
        i += stars;
      } else {
        tokens.push({ kind: "star" });
        i += stars;
      }
    } else if (char === "?") {
      tokens.push({ kind: "one" });
      i += 1;
    } else {
      tokens.push({ kind: "literal", char });
      i += 1;
    }
  }
  return tokens;
}

// EN: A state of the automaton of one pattern is `position * 2 + phase`; phase 1 means "inside a segment / after the
// EN: first character" for `dirs` and `rest` tokens.
// RU: Состояние автомата одного шаблона - `position * 2 + phase`; phase 1 означает "внутри сегмента / после первого
// RU: символа" для токенов `dirs` и `rest`.
type StateSet = ReadonlySet<number>;

function closure(tokens: readonly Token[], seeds: Iterable<number>): StateSet {
  const result = new Set<number>();
  const queue = [...seeds];
  while (queue.length > 0) {
    const state = queue.pop() as number;
    if (result.has(state)) {
      continue;
    }
    result.add(state);
    const position = state >> 1;
    const phase = state & 1;
    const token = tokens[position];
    if (token === undefined) {
      continue;
    }
    if (token.kind === "star") {
      queue.push((position + 1) * 2);
    } else if (token.kind === "dirs" && phase === 0) {
      queue.push((position + 1) * 2);
    } else if (token.kind === "rest") {
      if (!token.nonEmpty || phase === 1) {
        queue.push((position + 1) * 2);
      }
    }
  }
  return result;
}

function step(
  tokens: readonly Token[],
  states: StateSet,
  char: string,
): StateSet {
  const seeds: number[] = [];
  for (const state of states) {
    const position = state >> 1;
    const phase = state & 1;
    const token = tokens[position];
    if (token === undefined) {
      continue;
    }
    switch (token.kind) {
      case "literal":
        if (token.char === char) {
          seeds.push((position + 1) * 2);
        }
        break;
      case "one":
        if (char !== "/") {
          seeds.push((position + 1) * 2);
        }
        break;
      case "star":
        if (char !== "/") {
          seeds.push(position * 2);
        }
        break;
      case "dirs":
        if (char === "/") {
          if (phase === 1) {
            seeds.push(position * 2);
          }
        } else {
          seeds.push(position * 2 + 1);
        }
        break;
      case "rest":
        if (token.nonEmpty && phase === 0) {
          if (char !== "/") {
            seeds.push(position * 2 + 1);
          }
        } else {
          seeds.push(position * 2 + 1);
        }
        break;
    }
  }
  return closure(tokens, seeds);
}

// EN: Whether the regular languages of two brace-free patterns share a word: a search over the product automaton on
// EN: the alphabet of the literal characters of both patterns, `/` and one character that is none of them.
// RU: Есть ли общее слово у регулярных языков двух шаблонов без фигурных скобок: поиск по произведению автоматов на
// RU: алфавите из литеральных символов обоих шаблонов, `/` и одного символа, не совпадающего ни с одним из них.
function plainOverlap(a: string, b: string): boolean {
  const left = tokenize(a);
  const right = tokenize(b);
  const alphabet = new Set<string>(["/"]);
  for (const token of [...left, ...right]) {
    if (token.kind === "literal") {
      alphabet.add(token.char);
    }
  }
  let other = 0;
  while (alphabet.has(String.fromCodePoint(0x100 + other))) {
    other += 1;
  }
  alphabet.add(String.fromCodePoint(0x100 + other));

  const accept = (tokens: readonly Token[], states: StateSet): boolean =>
    states.has(tokens.length * 2);
  const key = (x: StateSet, y: StateSet): string =>
    `${[...x].sort((p, q) => p - q).join(",")}|${[...y].sort((p, q) => p - q).join(",")}`;
  const start: [StateSet, StateSet] = [closure(left, [0]), closure(right, [0])];
  const seen = new Set<string>([key(start[0], start[1])]);
  const queue: [StateSet, StateSet][] = [start];
  while (queue.length > 0) {
    const [x, y] = queue.pop() as [StateSet, StateSet];
    if (accept(left, x) && accept(right, y)) {
      return true;
    }
    for (const char of alphabet) {
      const nextX = step(left, x, char);
      const nextY = step(right, y, char);
      if (nextX.size === 0 || nextY.size === 0) {
        continue;
      }
      const id = key(nextX, nextY);
      if (!seen.has(id)) {
        seen.add(id);
        queue.push([nextX, nextY]);
      }
    }
  }
  return false;
}

// EN: A pattern without a leading `./`; a trailing slash means the whole directory.
// RU: Шаблон без ведущего `./`; завершающая косая черта означает весь каталог.
function normalize(pattern: string): string {
  let result = pattern;
  while (result.startsWith("./")) {
    result = result.slice(2);
  }
  return result.endsWith("/") ? `${result}**` : result;
}

/**
 * EN: True when some repository path matches both patterns. Braces are expanded, a trailing slash means the whole
 * EN: directory (`src/run/` is `src/run/**`), paths are case-sensitive. The decision is exact for the glob dialect of
 * EN: `src/shared/glob.ts`; a pattern with a syntax error is reported as overlapping.
 * RU: True, если некоторый путь репозитория подходит под оба шаблона. Фигурные скобки раскрываются, завершающая косая
 * RU: черта означает весь каталог (`src/run/` - это `src/run/**`), пути чувствительны к регистру. Решение точное для
 * RU: диалекта glob из `src/shared/glob.ts`; шаблон с синтаксической ошибкой считается пересекающимся.
 */
export function patternsOverlap(a: string, b: string): boolean {
  let left: string[];
  let right: string[];
  try {
    left = expandBraces(normalize(a));
    right = expandBraces(normalize(b));
  } catch {
    // EN: Unparsable patterns cannot be proven disjoint. RU: Для неразбираемых шаблонов непересечение не доказать.
    return true;
  }
  return left.some((x) => right.some((y) => plainOverlap(x, y)));
}

// EN: True when `pattern` names `directory` or something inside it.
// RU: True, если `pattern` называет `directory` или что-то внутри него.
function within(pattern: string, directory: string): boolean {
  const text = normalize(pattern).replace(/\/\*\*$/, "");
  return text === directory || text.startsWith(`${directory}/`);
}

function comparable(bolt: OwnedPaths): string[] {
  const boltDir = `memory-bank/bolts/${bolt.id}`;
  const unitDir = `memory-bank/intents/${bolt.intent}/units/${bolt.unit}`;
  return bolt.ownedPaths.filter(
    (pattern) => !within(pattern, boltDir) && !within(pattern, unitDir),
  );
}

/**
 * EN: The first overlapping pair of patterns of two bolts (patterns of `a` in order, then patterns of `b` in order), or
 * EN: undefined. Implicit paths: the bolt directory `memory-bank/bolts/<id>/` is unique per bolt and never compared;
 * EN: the unit directory `memory-bank/intents/<intent>/units/<unit>/`, shared by the bolts of one unit, is excluded
 * EN: from the comparison.
 * RU: Первая пересекающаяся пара шаблонов двух болтов (шаблоны `a` по порядку, затем шаблоны `b` по порядку) либо
 * RU: undefined. Неявные пути: каталог болта `memory-bank/bolts/<id>/` уникален для болта и никогда не сравнивается;
 * RU: каталог модуля `memory-bank/intents/<intent>/units/<unit>/`, общий для болтов одного модуля, исключается из
 * RU: сравнения.
 */
export function boltsOverlap(
  a: OwnedPaths,
  b: OwnedPaths,
): Overlap | undefined {
  const right = comparable(b);
  for (const x of comparable(a)) {
    for (const y of right) {
      if (patternsOverlap(x, y)) {
        return { a: x, b: y };
      }
    }
  }
  return undefined;
}

/**
 * EN: A validated `owned_paths` entry: absolute paths, `..` segments, a leading `:` or `-` are refused (exit 3).
 * RU: Проверенная запись `owned_paths`: абсолютные пути, сегменты `..`, ведущие `:` или `-` отклоняются (код 3).
 */
export function assertOwnedPath(entry: string): string {
  const refuse = (reason: string): never => {
    throw new RefusalError(
      `owned_paths entry ${JSON.stringify(entry)} is refused: ${reason}`,
    );
  };
  if (entry === "" || entry.includes("\0")) {
    return refuse("empty or contains a NUL character");
  }
  if (entry.startsWith("/")) {
    return refuse("absolute path");
  }
  if (entry.startsWith(":") || entry.startsWith("-")) {
    return refuse("leading ':' or '-'");
  }
  let alternatives: string[];
  try {
    alternatives = expandBraces(entry);
  } catch (error) {
    return refuse(error instanceof Error ? error.message : "invalid pattern");
  }
  for (const alternative of alternatives) {
    if (alternative.startsWith("/") || alternative.split("/").includes("..")) {
      return refuse("path leaves the repository");
    }
  }
  return entry;
}
