// EN: Static scan of test files: test names, assertion counts, skip markers, literals.
// RU: Статический разбор файлов тестов: имена тестов, число утверждений, маркеры пропуска, литералы.
import type { ProfileConfig } from "./types.js";

export interface TestFileScan {
  readonly tests: string[];
  readonly assertions: number;
  readonly skip_markers: number;
  /** EN: Calls whose titles cannot be resolved statically. RU: Вызовы, названия которых нельзя определить статически. */
  readonly unresolved_titles: number;
}

interface Lexed {
  /** EN: Same length as the source; comments and string contents are blanked. RU: Той же длины, что и исходный текст; комментарии и содержимое строк заменены пробелами. */
  readonly code: string;
  /** EN: Opening quote offset -> decoded value (`null` for interpolated templates). RU: Смещение открывающей кавычки -> значение (`null` для шаблонов с подстановкой). */
  readonly strings: Map<number, string | null>;
}

const ESCAPES: Record<string, string> = {
  n: "\n",
  t: "\t",
  r: "\r",
  "0": "\0",
};

function lex(content: string, go: boolean): Lexed {
  const code = content.split("");
  const strings = new Map<number, string | null>();
  const blank = (from: number, to: number): void => {
    for (let k = from; k < to; k += 1) {
      if (code[k] !== "\n") {
        code[k] = " ";
      }
    }
  };
  let i = 0;
  while (i < content.length) {
    const char = content.charAt(i);
    const next = content.charAt(i + 1);
    if (char === "/" && next === "/") {
      const end = content.indexOf("\n", i);
      const stop = end === -1 ? content.length : end;
      blank(i, stop);
      i = stop;
    } else if (char === "/" && next === "*") {
      const end = content.indexOf("*/", i + 2);
      const stop = end === -1 ? content.length : end + 2;
      blank(i, stop);
      i = stop;
    } else if (char === '"' || char === "'" || char === "`") {
      const raw = go && char === "`";
      const rune = go && char === "'";
      let j = i + 1;
      let value = "";
      let interpolated = false;
      while (j < content.length && content.charAt(j) !== char) {
        const c = content.charAt(j);
        if (c === "\\" && !raw) {
          const e = content.charAt(j + 1);
          value += ESCAPES[e] ?? e;
          j += 2;
          continue;
        }
        if (char === "`" && !go && c === "$" && content.charAt(j + 1) === "{") {
          interpolated = true;
        }
        if (c === "\n" && char !== "`") {
          break;
        }
        value += c;
        j += 1;
      }
      if (!rune) {
        strings.set(i, interpolated ? null : value);
      }
      blank(i + 1, j);
      i = j + 1;
    } else {
      i += 1;
    }
  }
  return { code: code.join(""), strings };
}

function bodyRange(code: string, from: number): [number, number] | null {
  const open = code.indexOf("{", from);
  if (open === -1) {
    return null;
  }
  let depth = 0;
  for (let k = open; k < code.length; k += 1) {
    const c = code.charAt(k);
    if (c === "{") {
      depth += 1;
    } else if (c === "}") {
      depth -= 1;
      if (depth === 0) {
        return [open, k];
      }
    }
  }
  return [open, code.length];
}

function countOccurrences(text: string, patterns: readonly string[]): number {
  let count = 0;
  for (const pattern of patterns) {
    if (pattern === "") {
      continue;
    }
    let at = text.indexOf(pattern);
    while (at !== -1) {
      count += 1;
      at = text.indexOf(pattern, at + pattern.length);
    }
  }
  return count;
}

interface Node {
  readonly name: string;
  readonly start: number;
  readonly end: number;
  readonly test: boolean;
}

// EN: Only calls that start an expression count: an identifier preceded by `.` or `?.` (ignoring whitespace) is a member of another expression, such as `regex.test(`; modifier chains that start with the identifier stay.
// RU: Учитываются только вызовы, начинающие выражение: идентификатор после `.` или `?.` (без учёта пробелов) является членом другого выражения, например `regex.test(`; цепочки модификаторов, начинающиеся с идентификатора, сохраняются.
const JS_CALL =
  /(?<![\w$])(?<!\.\s*)(describe|suite|it|test)((?:\.(?:skip|only|todo|concurrent|sequential|fails|each|for))*)\s*(\(|`)/g;
// EN: Vitest format placeholders of an `.each` / `.for` title: `%s %d %i %f %j %o %# %$` and `$identifier`.
// RU: Форматные подстановки vitest в названии `.each` / `.for`: `%s %d %i %f %j %o %# %$` и `$идентификатор`.
const EACH_PLACEHOLDER = /%[sdifjo#$]|\$[A-Za-z_]/;
const QUOTES = ["'", '"', "`"];

// EN: Offset after the parenthesis that closes the one opened just before `from`.
// RU: Смещение после скобки, закрывающей скобку, открытую непосредственно перед `from`.
function closeParen(code: string, from: number): number | null {
  let depth = 1;
  for (let k = from; k < code.length; k += 1) {
    const c = code.charAt(k);
    if (c === "(") {
      depth += 1;
    } else if (c === ")") {
      depth -= 1;
      if (depth === 0) {
        return k + 1;
      }
    }
  }
  return null;
}

// EN: Offset of the title quote of a call whose arguments start at `from`, or `null` when the title is not a literal.
// RU: Смещение кавычки названия вызова, аргументы которого начинаются в `from`, либо `null`, если название не литерал.
function titleQuote(code: string, from: number): number | null {
  const lead = /^\s*/.exec(code.slice(from));
  const at = from + (lead?.[0].length ?? 0);
  return QUOTES.includes(code.charAt(at)) ? at : null;
}

// EN: End offset of the first argument that starts at `from`: the first top-level comma or the closing parenthesis.
// RU: Смещение конца первого аргумента, начинающегося в `from`: первая запятая верхнего уровня или закрывающая скобка.
function argumentEnd(code: string, from: number): number {
  let depth = 0;
  for (let k = from; k < code.length; k += 1) {
    const c = code.charAt(k);
    if (c === "(" || c === "[" || c === "{") {
      depth += 1;
    } else if (c === ")" || c === "]" || c === "}") {
      if (depth === 0) {
        return k;
      }
      depth -= 1;
    } else if (c === "," && depth === 0) {
      return k;
    }
  }
  return code.length;
}
const GO_FUNC = /\bfunc\s+(Test\w*)\s*\(\s*\w+\s+\*testing\.T\s*\)/g;
const GO_RUN = /\b\w+\.Run\s*\(\s*(["`])/g;

function jsTests(
  lexed: Lexed,
  content: string,
): { names: string[]; unresolved: number } {
  const nodes: Node[] = [];
  const tests: { index: number; title: string }[] = [];
  let unresolved = 0;
  for (const match of lexed.code.matchAll(JS_CALL)) {
    const each = /\.(?:each|for)$/.test(match[2] ?? "");
    const tagged = match[3] === "`";
    let argsAt = match.index + match[0].length;
    if (tagged && !each) {
      continue;
    }
    if (each) {
      // EN: The table is either the parenthesised argument list or a tagged template; the title follows it in a second call.
      // RU: Таблица - это список аргументов в скобках либо шаблон с тегом; название идет во втором вызове.
      const table = tagged
        ? lexed.code.indexOf("`", argsAt) + 1
        : closeParen(lexed.code, argsAt);
      const call =
        table === null || table === 0
          ? null
          : /^\s*\(/.exec(lexed.code.slice(table));
      if (table === null || call === null) {
        continue;
      }
      argsAt = table + call[0].length;
    }
    const quote = titleQuote(lexed.code, argsAt);
    if (quote === null) {
      // EN: A non-literal title of an each-call cannot be resolved statically.
      // RU: Нелитеральное название each-вызова нельзя определить статически.
      if (each) {
        unresolved += 1;
        // EN: A suite level with a non-literal title stays in the names as the title expression written in the file.
        // RU: Уровень набора с нелитеральным названием остается в именах как выражение названия, записанное в файле.
        if (match[1] === "describe" || match[1] === "suite") {
          const end = argumentEnd(lexed.code, argsAt);
          const callback = /(=>|\))\s*\{/.exec(lexed.code.slice(end));
          const range =
            callback === null
              ? null
              : bodyRange(lexed.code, end + callback.index);
          const expression = content.slice(argsAt, end).trim();
          if (range !== null && expression !== "") {
            nodes.push({
              name: expression,
              start: range[0],
              end: range[1],
              test: false,
            });
          }
        }
      }
      continue;
    }
    const value = lexed.strings.get(quote);
    const titleEnd =
      lexed.code.indexOf(lexed.code.charAt(quote), quote + 1) + 1;
    const written = content.slice(quote + 1, Math.max(quote + 1, titleEnd - 1));
    const title =
      value !== undefined &&
      value !== null &&
      !(each && EACH_PLACEHOLDER.test(value))
        ? value
        : null;
    if (title === null) {
      unresolved += 1;
    }
    if (match[1] === "describe" || match[1] === "suite") {
      const callback = /(=>|\))\s*\{/.exec(lexed.code.slice(titleEnd));
      if (callback !== null) {
        const range = bodyRange(lexed.code, titleEnd + callback.index);
        if (range !== null) {
          nodes.push({
            name: title ?? written,
            start: range[0],
            end: range[1],
            test: false,
          });
        }
      }
    } else if (title !== null) {
      tests.push({ index: quote, title });
    }
  }
  const names: string[] = [];
  for (const test of tests) {
    const ancestors = nodes
      .filter((node) => node.start < test.index && test.index < node.end)
      .sort((a, b) => a.start - b.start)
      .map((node) => node.name);
    names.push([...ancestors, test.title].join(" > "));
  }
  return { names, unresolved };
}

function goTests(lexed: Lexed): string[] {
  const code = lexed.code;
  const nodes: Node[] = [];
  const order: { index: number; name: string }[] = [];
  for (const match of code.matchAll(GO_FUNC)) {
    const range = bodyRange(code, match.index + match[0].length);
    if (range !== null) {
      nodes.push({
        name: match[1] ?? "",
        start: range[0],
        end: range[1],
        test: true,
      });
    }
    order.push({ index: match.index, name: match[1] ?? "" });
  }
  for (const match of code.matchAll(GO_RUN)) {
    const quote = match.index + match[0].length - 1;
    const title = lexed.strings.get(quote);
    if (title === undefined || title === null) {
      continue;
    }
    const titleEnd = code.indexOf(match[1] ?? '"', quote + 1) + 1;
    const callback = /func\s*\([^)]*\)\s*\{/.exec(code.slice(titleEnd));
    if (callback !== null) {
      const range = bodyRange(code, titleEnd + callback.index);
      if (range !== null) {
        nodes.push({
          name: title.replace(/ /g, "_"),
          start: range[0],
          end: range[1],
          test: false,
        });
      }
    }
    order.push({ index: quote, name: title.replace(/ /g, "_") });
  }
  const names: string[] = [];
  for (const item of order.sort((a, b) => a.index - b.index)) {
    const own = nodes.find(
      (node) => node.name === item.name && node.start > item.index,
    );
    const ancestors = nodes
      .filter(
        (node) =>
          node !== own && node.start < item.index && item.index < node.end,
      )
      .sort((a, b) => a.start - b.start)
      .map((node) => node.name);
    const isFunc = nodes.some((node) => node.test && node.name === item.name);
    names.push(
      isFunc && ancestors.length === 0
        ? item.name
        : [...ancestors, item.name].join("/"),
    );
  }
  return names;
}

/**
 * EN: Test names (vitest: ` > `; Go: `/`), assertion count and skip marker count of one test file.
 * RU: Имена тестов (vitest: ` > `; Go: `/`), число утверждений и маркеров пропуска одного файла тестов.
 */
export function scanTestFile(
  file: string,
  content: string,
  profile: Pick<ProfileConfig, "assertion_patterns" | "skip_patterns">,
): TestFileScan {
  const go = file.endsWith(".go");
  const lexed = lex(content, go);
  const scanned = go
    ? { names: goTests(lexed), unresolved: 0 }
    : jsTests(lexed, content);
  return {
    tests: [...new Set(scanned.names)].sort(),
    assertions: countOccurrences(lexed.code, profile.assertion_patterns),
    skip_markers: countOccurrences(lexed.code, profile.skip_patterns),
    unresolved_titles: scanned.unresolved,
  };
}

/**
 * EN: String literals and numbers of at least `minLength` characters, without duplicates.
 * RU: Строковые литералы и числа длиной не менее `minLength` символов, без повторов.
 */
export function extractLiterals(content: string, minLength = 6): string[] {
  const lexed = lex(content, false);
  const found: { index: number; value: string }[] = [];
  for (const [index, value] of lexed.strings) {
    if (value !== null && value.length >= minLength) {
      found.push({ index, value });
    }
  }
  for (const match of lexed.code.matchAll(/(?<![\w.])\d{6,}(?![\w.])/g)) {
    if (match[0].length >= minLength) {
      found.push({ index: match.index, value: match[0] });
    }
  }
  return [
    ...new Set(
      found.sort((a, b) => a.index - b.index).map((item) => item.value),
    ),
  ];
}

const JS_CATCH_ALL = [
  /(?<!\.)\bcatch\s*(?:\([^)]*\))?\s*\{\s*\}/g,
  /\.catch\s*\(\s*(?:function\s*\w*\s*\(\s*\w*\s*\)\s*\{\s*\}|(?:async\s*)?\(\s*\w*\s*\)\s*=>\s*(?:\{\s*\}|undefined|null|void 0))\s*\)/g,
];
const GO_CATCH_ALL = [
  /\brecover\s*\(\s*\)/g,
  /\bif\s+err\s*!=\s*nil\s*\{\s*\}/g,
];

/**
 * EN: Number of catch-all handlers in a test file: empty `catch` blocks and promise catches that drop the error
 * EN: (TypeScript), `recover()` calls and empty `if err != nil` branches (Go). Comments and strings are ignored.
 * RU: Число обработчиков-ловушек в файле тестов: пустые блоки `catch` и перехваты промисов, отбрасывающие ошибку
 * RU: (TypeScript), вызовы `recover()` и пустые ветки `if err != nil` (Go). Комментарии и строки игнорируются.
 */
export function countCatchAllHandlers(file: string, content: string): number {
  const go = file.endsWith(".go");
  const { code } = lex(content, go);
  return (go ? GO_CATCH_ALL : JS_CATCH_ALL).reduce(
    (total, pattern) => total + [...code.matchAll(pattern)].length,
    0,
  );
}

// EN: Top-level comma separated arguments of a call body; nested brackets stay together.
// RU: Аргументы тела вызова через запятую верхнего уровня; вложенные скобки остаются вместе.
function splitArguments(body: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let k = 0; k < body.length; k += 1) {
    const c = body.charAt(k);
    if ("([{".includes(c)) {
      depth += 1;
    } else if (")]}".includes(c)) {
      depth -= 1;
    } else if (c === "," && depth === 0) {
      parts.push(body.slice(start, k));
      start = k + 1;
    }
  }
  parts.push(body.slice(start));
  return parts.map((part) => part.trim()).filter((part) => part !== "");
}

const NUMBER = /^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i;
const TOLERANCE_KEY =
  /\b(?:delta|epsilon|eps|tolerance|tol|atol|rtol)\s*:\s*(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)/gi;
const CLOSE_TO = /\.toBeCloseTo\s*\(((?:[^()]|\([^()]*\))*)\)/g;
const GO_DELTA = /\b(?:InDelta|InEpsilon)\s*\(((?:[^()]|\([^()]*\))*)\)/g;

/**
 * EN: The widest numeric tolerance used by the assertions of a test file, or `null` when there is none:
 * EN: `toBeCloseTo(x, digits)` is `10^-digits` (two digits by default), tolerance options (`delta`, `epsilon`, `tol`, ...)
 * EN: and the last argument of Go `InDelta`/`InEpsilon` are taken as written.
 * RU: Наиболее широкий числовой допуск в утверждениях файла тестов либо `null`, если допусков нет:
 * RU: `toBeCloseTo(x, digits)` - это `10^-digits` (по умолчанию две цифры), опции допуска (`delta`, `epsilon`, `tol`, ...)
 * RU: и последний аргумент Go `InDelta`/`InEpsilon` берутся как записаны.
 */
export function maxTolerance(file: string, content: string): number | null {
  const go = file.endsWith(".go");
  const { code } = lex(content, go);
  const values: number[] = [];
  if (go) {
    for (const match of code.matchAll(GO_DELTA)) {
      const last = splitArguments(match[1] ?? "").at(-1);
      if (last !== undefined && NUMBER.test(last)) {
        values.push(Number(last));
      }
    }
  } else {
    for (const match of code.matchAll(CLOSE_TO)) {
      const args = splitArguments(match[1] ?? "");
      if (args.length === 1) {
        values.push(10 ** -2);
      } else if (args.length === 2 && NUMBER.test(args[1] ?? "")) {
        values.push(10 ** -Number(args[1]));
      }
    }
    for (const match of code.matchAll(TOLERANCE_KEY)) {
      values.push(Number(match[1]));
    }
  }
  return values.length === 0 ? null : Math.max(...values);
}
