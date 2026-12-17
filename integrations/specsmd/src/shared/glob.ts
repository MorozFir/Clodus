import { GlobSyntaxError } from "./errors.js";

// EN: Minimal glob matcher for POSIX paths: `**` crosses segments, `*` and `?` stay inside one,
// EN: braces are alternatives, `\` escapes. Dotfiles match; there is no negation or character class.
// RU: Минимальный glob для POSIX-путей: `**` пересекает сегменты, `*` и `?` остаются внутри сегмента,
// RU: фигурные скобки - альтернативы, `\` экранирует. Файлы с точкой совпадают; отрицаний и классов нет.

/**
 * EN: Expands brace sets (nested and empty items allowed) into plain alternatives.
 * RU: Раскрывает наборы в фигурных скобках (допустимы вложенность и пустые элементы) в обычные альтернативы.
 */
export function expandBraces(pattern: string): string[] {
  let depth = 0;
  let start = -1;
  const commas: number[] = [];
  for (let i = 0; i < pattern.length; i += 1) {
    const char = pattern.charAt(i);
    if (char === "\\") {
      if (i === pattern.length - 1) {
        throw new GlobSyntaxError(pattern, "trailing backslash");
      }
      i += 1;
    } else if (char === "{") {
      if (depth === 0) {
        start = i;
        commas.length = 0;
      }
      depth += 1;
    } else if (char === "," && depth === 1) {
      commas.push(i);
    } else if (char === "}") {
      if (depth === 0) {
        throw new GlobSyntaxError(pattern, "unmatched closing brace");
      }
      depth -= 1;
      if (depth === 0) {
        const bounds = [start, ...commas, i];
        const prefix = pattern.slice(0, start);
        const suffix = pattern.slice(i + 1);
        const results: string[] = [];
        for (let k = 0; k < bounds.length - 1; k += 1) {
          const item = pattern.slice((bounds[k] ?? 0) + 1, bounds[k + 1]);
          for (const expanded of expandBraces(`${prefix}${item}${suffix}`)) {
            results.push(expanded);
          }
        }
        return results;
      }
    }
  }
  if (depth !== 0) {
    throw new GlobSyntaxError(pattern, "unclosed brace");
  }
  return [pattern];
}

function escapeRegExp(char: string): string {
  return /[\\^$.*+?()[\]{}|/-]/.test(char) ? `\\${char}` : char;
}

function toRegExpSource(pattern: string): string {
  let source = "";
  let i = 0;
  while (i < pattern.length) {
    const char = pattern.charAt(i);
    if (char === "\\") {
      source += escapeRegExp(pattern.charAt(i + 1));
      i += 2;
    } else if (char === "*") {
      let stars = 1;
      while (pattern.charAt(i + stars) === "*") {
        stars += 1;
      }
      const atSegmentStart = i === 0 || pattern.charAt(i - 1) === "/";
      const next = pattern.charAt(i + stars);
      if (stars >= 2 && atSegmentStart && next === "/") {
        source += "(?:[^/]+/)*";
        i += stars + 1;
      } else if (stars >= 2 && atSegmentStart && next === "") {
        source += i === 0 ? ".*" : "[^/].*";
        i += stars;
      } else {
        source += "[^/]*";
        i += stars;
      }
    } else if (char === "?") {
      source += "[^/]";
      i += 1;
    } else {
      source += escapeRegExp(char);
      i += 1;
    }
  }
  return source;
}

const cache = new Map<string, RegExp>();

/**
 * EN: Compiles a glob to an anchored regular expression (without global or sticky flags).
 * RU: Компилирует glob в привязанное регулярное выражение (без флагов global и sticky).
 */
export function compileGlob(pattern: string): RegExp {
  const cached = cache.get(pattern);
  if (cached !== undefined) {
    return cached;
  }
  const alternatives = expandBraces(pattern).map((item) =>
    toRegExpSource(item),
  );
  const compiled = new RegExp(`^(?:${alternatives.join("|")})$`, "s");
  cache.set(pattern, compiled);
  return compiled;
}

/**
 * EN: True when the POSIX path matches the pattern.
 * RU: True, если POSIX-путь соответствует шаблону.
 */
export function globMatch(pattern: string, path: string): boolean {
  return compileGlob(pattern).test(path);
}

/**
 * EN: True when the path matches at least one pattern.
 * RU: True, если путь соответствует хотя бы одному шаблону.
 */
export function globMatchAny(
  patterns: readonly string[],
  path: string,
): boolean {
  return patterns.some((pattern) => globMatch(pattern, path));
}
