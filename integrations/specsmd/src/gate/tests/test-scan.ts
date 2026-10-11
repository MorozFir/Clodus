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
  /** EN: Same length as the source; only comments are blanked, strings stay. RU: Той же длины, что и исходный текст; заменены пробелами только комментарии, строки сохранены. */
  readonly plain: string;
  /** EN: Same length as the source; like `code`, and regex literal contents are blanked too (bounds of calls and bodies only). RU: Той же длины, что и исходный текст; как `code`, и содержимое регулярных выражений тоже заменено пробелами (только границы вызовов и тел). */
  readonly structure: string;
}

const ESCAPES: Record<string, string> = {
  n: "\n",
  t: "\t",
  r: "\r",
  "0": "\0",
};

// EN: Words after which a `/` starts a regex literal.
// RU: Слова, после которых `/` начинает регулярное выражение.
const REGEX_WORDS = new Set([
  "return",
  "typeof",
  "case",
  "do",
  "else",
  "in",
  "of",
  "new",
  "delete",
  "void",
  "throw",
  "instanceof",
  "yield",
  "await",
]);
const REGEX_PREVIOUS = "(,=:[!&|?{};+-*%<>~^";

// EN: Whether a `/` at `at` may start a regex literal, judging by the last significant character of `code` before it.
// RU: Может ли `/` в позиции `at` начинать регулярное выражение, судя по последнему значимому символу `code` перед ним.
function startsRegex(code: readonly string[], at: number): boolean {
  let k = at - 1;
  while (k >= 0 && /\s/.test(code[k] ?? "")) {
    k -= 1;
  }
  if (k < 0) {
    return true;
  }
  const previous = code[k] ?? "";
  if (REGEX_PREVIOUS.includes(previous)) {
    return true;
  }
  if (!/[\w$]/.test(previous)) {
    return false;
  }
  let from = k;
  while (from > 0 && /[\w$]/.test(code[from - 1] ?? "")) {
    from -= 1;
  }
  return REGEX_WORDS.has(code.slice(from, k + 1).join(""));
}

// EN: End offset (after the flags) of the regex literal that starts at `at`, or `null` when a line break comes first.
// RU: Смещение конца (после флагов) регулярного выражения, начинающегося в `at`, либо `null`, если раньше встретился перенос строки.
function regexEnd(content: string, at: number): number | null {
  let inClass = false;
  for (let j = at + 1; j < content.length; j += 1) {
    const c = content.charAt(j);
    if (c === "\n") {
      return null;
    }
    if (c === "\\") {
      if (content.charAt(j + 1) === "\n") {
        return null;
      }
      j += 1;
    } else if (c === "[") {
      inClass = true;
    } else if (c === "]") {
      inClass = false;
    } else if (c === "/" && !inClass) {
      let end = j + 1;
      while (/[A-Za-z]/.test(content.charAt(end))) {
        end += 1;
      }
      return end;
    }
  }
  return null;
}

function lex(content: string, go: boolean, isRegex = false): Lexed {
  const code = content.split("");
  const plain = content.split("");
  const strings = new Map<number, string | null>();
  const blank = (from: number, to: number): void => {
    for (let k = from; k < to; k += 1) {
      if (code[k] !== "\n") {
        code[k] = " ";
      }
    }
  };
  const blankPlain = (from: number, to: number): void => {
    for (let k = from; k < to; k += 1) {
      if (plain[k] !== "\n") {
        plain[k] = " ";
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
      blankPlain(i, stop);
      i = stop;
    } else if (char === "/" && next === "*") {
      const end = content.indexOf("*/", i + 2);
      const stop = end === -1 ? content.length : end + 2;
      blank(i, stop);
      blankPlain(i, stop);
      i = stop;
    } else if (
      isRegex &&
      char === "/" &&
      startsRegex(code, i) &&
      regexEnd(content, i) !== null
    ) {
      const end = regexEnd(content, i) ?? i + 1;
      blank(i + 1, end - 1);
      i = end;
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
  const joined = code.join("");
  return {
    code: joined,
    strings,
    plain: plain.join(""),
    structure: go || isRegex ? joined : lex(content, false, true).code,
  };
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
  /** EN: The suite is `skipIf`/`runIf`. RU: Набор объявлен через `skipIf`/`runIf`. */
  readonly conditional?: boolean;
}

// EN: Only calls that start an expression count: an identifier preceded by `.` or `?.` (ignoring whitespace) is a member of another expression, such as `regex.test(`; modifier chains that start with the identifier stay.
// RU: Учитываются только вызовы, начинающие выражение: идентификатор после `.` или `?.` (без учёта пробелов) является членом другого выражения, например `regex.test(`; цепочки модификаторов, начинающиеся с идентификатора, сохраняются.
const JS_HEAD = /(?<![\w$])(?<!\.\s*)(describe|suite|it|test)(?![\w$])/g;
const JS_MODIFIER =
  /^\.(skip|only|todo|concurrent|sequential|fails|each|for)(?![\w$])/;
const JS_CONDITION = /^\.(?:skipIf|runIf)\s*\(/;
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
): { names: string[]; unresolved: number; conditional: string[] } {
  const nodes: Node[] = [];
  const tests: { index: number; title: string; conditional: boolean }[] = [];
  let unresolved = 0;
  for (const head of lexed.code.matchAll(JS_HEAD)) {
    // EN: Modifier chain: plain modifiers and `skipIf(<expr>)` / `runIf(<expr>)` with a balanced condition.
    // RU: Цепочка модификаторов: простые модификаторы и `skipIf(<expr>)` / `runIf(<expr>)` со сбалансированным условием.
    let at = head.index + head[0].length;
    let modifiers = "";
    let conditional = false;
    for (;;) {
      const rest = lexed.code.slice(at);
      const simple = JS_MODIFIER.exec(rest);
      const condition = JS_CONDITION.exec(rest);
      if (simple !== null) {
        modifiers += simple[0];
        at += simple[0].length;
      } else if (condition !== null) {
        const close = closeParen(lexed.structure, at + condition[0].length);
        if (close === null) {
          break;
        }
        conditional = true;
        at = close;
      } else {
        break;
      }
    }
    const opener = /^\s*(\(|`)/.exec(lexed.code.slice(at));
    if (opener === null) {
      continue;
    }
    const kind = head[1] ?? "";
    const each = /\.(?:each|for)$/.test(modifiers);
    const tagged = opener[1] === "`";
    let argsAt = at + opener[0].length;
    if (tagged && !each) {
      continue;
    }
    if (each) {
      // EN: The table is either the parenthesised argument list or a tagged template; the title follows it in a second call.
      // RU: Таблица - это список аргументов в скобках либо шаблон с тегом; название идет во втором вызове.
      const table = tagged
        ? lexed.code.indexOf("`", argsAt) + 1
        : closeParen(lexed.structure, argsAt);
      const call =
        table === null || table === 0
          ? null
          : /^\s*\(/.exec(lexed.code.slice(table));
      if (table === null || call === null) {
        continue;
      }
      argsAt = table + call[0].length;
    }
    // EN: The callback of a suite is searched only inside the arguments of the same call.
    // RU: Колбэк набора ищется только внутри аргументов того же вызова.
    const limit = closeParen(lexed.structure, argsAt) ?? lexed.code.length;
    const bounded = lexed.structure.slice(0, limit);
    const quote = titleQuote(lexed.code, argsAt);
    if (quote === null) {
      // EN: A non-literal title of an each-call cannot be resolved statically.
      // RU: Нелитеральное название each-вызова нельзя определить статически.
      if (each) {
        unresolved += 1;
        // EN: A suite level with a non-literal title stays in the names as the title expression (comments removed, blanks collapsed).
        // RU: Уровень набора с нелитеральным названием остается в именах как выражение названия (без комментариев, пробелы схлопнуты).
        if (kind === "describe" || kind === "suite") {
          const end = Math.min(argumentEnd(lexed.structure, argsAt), limit);
          const callback = /(=>|\))\s*\{/.exec(bounded.slice(end));
          const range =
            callback === null ? null : bodyRange(bounded, end + callback.index);
          const expression = lexed.plain
            .slice(argsAt, end)
            .replace(/\s+/g, " ")
            .trim();
          if (range !== null && expression !== "") {
            nodes.push({
              name: expression,
              start: range[0],
              end: range[1],
              test: false,
              conditional,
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
    if (kind === "describe" || kind === "suite") {
      const callback = /(=>|\))\s*\{/.exec(bounded.slice(titleEnd));
      if (callback !== null) {
        const range = bodyRange(bounded, titleEnd + callback.index);
        if (range !== null) {
          nodes.push({
            name: title ?? written,
            start: range[0],
            end: range[1],
            test: false,
            conditional,
          });
        }
      }
    } else if (title !== null) {
      tests.push({ index: quote, title, conditional });
    }
  }
  const names: string[] = [];
  const skipped: string[] = [];
  for (const test of tests) {
    const enclosing = nodes
      .filter((node) => node.start < test.index && test.index < node.end)
      .sort((a, b) => a.start - b.start);
    const name = [...enclosing.map((node) => node.name), test.title].join(
      " > ",
    );
    names.push(name);
    if (
      test.conditional ||
      enclosing.some((node) => node.conditional === true)
    ) {
      skipped.push(name);
    }
  }
  return { names, unresolved, conditional: skipped };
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

// EN: Code view without whitespace next to `.` and before `(`, so `it.skipIf (x)` and `it . skipIf(x)` match `.skipIf(`.
// RU: Представление кода без пробелов рядом с `.` и перед `(`, чтобы `it.skipIf (x)` и `it . skipIf(x)` совпадали с `.skipIf(`.
function compactCode(code: string): string {
  return code.replace(/\s+(?=[.(])/g, "").replace(/\.\s+/g, ".");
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
    ? { names: goTests(lexed), unresolved: 0, conditional: [] }
    : jsTests(lexed, content);
  return {
    tests: [...new Set(scanned.names)].sort(),
    assertions: countOccurrences(lexed.code, profile.assertion_patterns),
    skip_markers: countOccurrences(
      compactCode(lexed.code),
      profile.skip_patterns,
    ),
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

/**
 * EN: Names of the tests that are conditionally skipped: their own call or an enclosing suite is `skipIf` / `runIf`
 * EN: (vitest only; Go files give an empty list). A runner list omits such tests when the condition holds.
 * RU: Имена условно пропускаемых тестов: их собственный вызов или объемлющий набор объявлен через `skipIf` / `runIf`
 * RU: (только vitest; для файлов Go список пуст). Список средства запуска не содержит такие тесты, когда условие выполнено.
 */
export function conditionalTestNames(file: string, content: string): string[] {
  if (file.endsWith(".go")) {
    return [];
  }
  return [...new Set(jsTests(lex(content, false), content).conditional)].sort();
}
