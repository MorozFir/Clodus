// EN: Subtest names of Go tests created with a non-literal `t.Run` name, read from a `go test -json` run.
// RU: Имена подтестов Go, созданных с нелитеральным именем `t.Run`, из запуска `go test -json`.
import { posix } from "node:path";
import { runTestCommand } from "./run-tests.js";
import type { EffectiveConfig, ProfileConfig } from "./types.js";

export interface GoDynamicRuns {
  readonly functions: readonly string[];
  readonly calls: number;
}

export interface GoFileRuns extends GoDynamicRuns {
  readonly tests: readonly string[];
  readonly helper: boolean;
}

/**
 * EN: Raised by a body that is not implemented yet.
 * RU: Выбрасывается телом, которое еще не реализовано.
 */
export class NotImplementedError extends Error {
  constructor(message = "not implemented") {
    super(message);
    this.name = "NotImplementedError";
  }
}

export type GoSubtestOutcome =
  | { readonly ok: true; readonly names: readonly string[] }
  | { readonly ok: false; readonly reason: string };

// EN: Source with comments blanked, and the contents of strings and runes too unless `keepStrings` is set; quotes and
// EN: line breaks stay in place.
// RU: Исходный текст с пустыми комментариями и, если не задан `keepStrings`, содержимым строк и рун; кавычки и
// RU: переводы строк остаются на месте.
function blankGo(content: string, keepStrings = false): string {
  const code = content.split("");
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
      let j = i + 1;
      while (j < content.length && content.charAt(j) !== char) {
        if (char !== "`" && content.charAt(j) === "\\") {
          j += 2;
          continue;
        }
        if (char !== "`" && content.charAt(j) === "\n") {
          break;
        }
        j += 1;
      }
      if (!keepStrings) {
        blank(i + 1, Math.min(j, content.length));
      }
      i = j + 1;
    } else {
      i += 1;
    }
  }
  return code.join("");
}

// EN: Offset of the brace that closes the one opened at `open`, or the end of the text when it is not closed.
// RU: Смещение скобки, закрывающей открытую в `open`, либо конец текста, если она не закрыта.
function closingBrace(code: string, open: number): number {
  let depth = 0;
  for (let k = open; k < code.length; k += 1) {
    const c = code.charAt(k);
    if (c === "{") {
      depth += 1;
    } else if (c === "}") {
      depth -= 1;
      if (depth === 0) {
        return k;
      }
    }
  }
  return code.length;
}

// EN: A test function: `func TestX(<name> *testing.T)`; `TestMain` with `*testing.M` does not match. As in `go test`,
// EN: a prefix names an entry point only when it is not followed by a lower-case letter (`Testify` is a plain function).
// RU: Тестовая функция: `func TestX(<name> *testing.T)`; `TestMain` с `*testing.M` не подходит. Как и в `go test`,
// RU: префикс задает точку входа, только если за ним не идет строчная буква (`Testify` - обычная функция).
const TEST_FUNCTION =
  /^func\s+(Test(?![a-z])\w*)\s*\(\s*\w+\s+\*testing\.T\s*\)/gm;
const IGNORED_FUNCTION =
  /^func\s+(?:Benchmark|Fuzz|Example)(?![a-z])\w*\s*\(/gm;
const IMPORT_SINGLE = /^import\s+(?:[\w.]+\s+)?"([^"\n]+)"/gm;
const IMPORT_BLOCK = /^import\s*\(([^)]*)\)/gm;
const QUOTED = /"([^"\n]+)"/g;
const RUN_CALL = /\b[A-Za-z_]\w*\s*\.\s*Run\s*\(/g;
const LONE_LITERAL = /^\s*(?:"\s*"|`\s*`)\s*$/;

// EN: Whether the argument list opened at `open` has two or more arguments and its first one is not a lone string literal.
// RU: Есть ли в списке аргументов, открытом в `open`, два и более аргумента и первый не одиночный строковый литерал.
function isDynamicCall(code: string, open: number): boolean {
  let depth = 0;
  let firstEnd = -1;
  let secondStart = -1;
  for (let k = open; k < code.length; k += 1) {
    const c = code.charAt(k);
    if (c === "(" || c === "[" || c === "{") {
      depth += 1;
    } else if (c === ")" || c === "]" || c === "}") {
      depth -= 1;
      if (depth === 0) {
        break;
      }
    } else if (c === "," && depth === 1 && firstEnd === -1) {
      firstEnd = k;
      secondStart = k + 1;
    }
  }
  if (firstEnd === -1) {
    return false;
  }
  // EN: A trailing comma without a second argument does not make the call dynamic.
  // RU: Завершающая запятая без второго аргумента не делает вызов динамическим.
  let end = secondStart;
  let level = 0;
  for (; end < code.length; end += 1) {
    const c = code.charAt(end);
    if (c === "(" || c === "[" || c === "{") {
      level += 1;
    } else if (c === ")" || c === "]" || c === "}") {
      if (level === 0) {
        break;
      }
      level -= 1;
    }
  }
  if (code.slice(secondStart, end).trim() === "") {
    return false;
  }
  return !LONE_LITERAL.test(code.slice(open + 1, firstEnd));
}

/**
 * EN: Same detection as `findDynamicRuns` plus the test function names and the helper flag of one Go file. Dynamic
 * EN: calls inside `Benchmark*`, `Fuzz*` and `Example*` functions are ignored: `go test -run <Test regex>` never runs them.
 * RU: Тот же поиск, что и в `findDynamicRuns`, плюс имена тестовых функций и признак вспомогательной функции файла Go.
 * RU: Динамические вызовы внутри `Benchmark*`, `Fuzz*` и `Example*` игнорируются: `go test -run <Test regex>` их не запускает.
 * EN: Outside a `_test.go` file (`testFile` false) there are no entry points: every dynamic call is a helper call.
 * RU: Вне файла `_test.go` (`testFile` равно false) точек входа нет: каждый динамический вызов является вспомогательным.
 */
export function scanGoRuns(content: string, testFile = true): GoFileRuns {
  const code = blankGo(content);
  const ranges: { name: string | null; from: number; to: number }[] = [];
  for (const [pattern, named] of [
    [TEST_FUNCTION, true],
    [IGNORED_FUNCTION, false],
  ] as const) {
    for (const match of testFile ? code.matchAll(pattern) : []) {
      const open = code.indexOf("{", match.index);
      if (open !== -1) {
        ranges.push({
          name: named ? (match[1] ?? "") : null,
          from: match.index,
          to: closingBrace(code, open),
        });
      }
    }
  }
  const tests = [
    ...new Set(
      ranges.flatMap((range) => (range.name === null ? [] : [range.name])),
    ),
  ].sort();
  const functions = new Set<string>();
  let calls = 0;
  let helper = false;
  for (const call of code.matchAll(RUN_CALL)) {
    if (!isDynamicCall(code, call.index + call[0].length - 1)) {
      continue;
    }
    const owner = ranges.find(
      (range) => call.index >= range.from && call.index <= range.to,
    );
    if (owner === undefined) {
      helper = true;
    } else if (owner.name === null) {
      continue;
    } else {
      functions.add(owner.name);
    }
    calls += 1;
  }
  if (helper) {
    for (const name of tests) {
      functions.add(name);
    }
  }
  return { functions: [...functions].sort(), calls, tests, helper };
}

/**
 * EN: Test functions with a dynamic `t.Run` and the number of dynamic calls of a Go test file; a dynamic call
 * EN: outside every test function (a helper) makes every test function of the file dynamic.
 * RU: Тестовые функции с динамическим `t.Run` и число динамических вызовов в файле Go-тестов; динамический вызов
 * RU: вне тестовых функций (во вспомогательной) делает динамической каждую тестовую функцию файла.
 */
export function findDynamicRuns(content: string): GoDynamicRuns {
  const { functions, calls } = scanGoRuns(content);
  return { functions, calls };
}

// EN: Import paths of a Go file, from single and grouped import declarations.
// RU: Пути импорта файла Go из одиночных и сгруппированных деклараций импорта.
function importPaths(source: string): string[] {
  const content = blankGo(source, true);
  const paths: string[] = [];
  for (const match of content.matchAll(IMPORT_SINGLE)) {
    paths.push(match[1] ?? "");
  }
  for (const block of content.matchAll(IMPORT_BLOCK)) {
    for (const item of (block[1] ?? "").matchAll(QUOTED)) {
      paths.push(item[1] ?? "");
    }
  }
  return paths;
}

/**
 * EN: Dynamic test functions of every `_test.go` file of the given Go files, resolved per package directory: a helper
 * EN: call in any Go file of the directory makes every test function of the directory dynamic, and a test file that imports a
 * EN: package directory holding a dynamic helper (matched by the last path element) is dynamic as a whole.
 * RU: Динамические тестовые функции каждого `_test.go` файла из заданных файлов Go с учетом каталога пакета: вызов
 * RU: во вспомогательной функции любого файла Go каталога делает динамической каждую тестовую функцию каталога, а
 * RU: тестовый файл, импортирующий каталог с динамической вспомогательной функцией (по последнему элементу пути),
 * RU: динамичен целиком.
 */
export function packageDynamicRuns(
  files: ReadonlyMap<string, string>,
): Map<string, GoFileRuns> {
  const scans = new Map<string, GoFileRuns>();
  const helperDirectories = new Set<string>();
  const utilityNames = new Set<string>();
  for (const [file, content] of files) {
    const scan = scanGoRuns(content, file.endsWith("_test.go"));
    scans.set(file, scan);
    if (!scan.helper) {
      continue;
    }
    const directory = posix.dirname(file);
    helperDirectories.add(directory);
    if (!file.endsWith("_test.go")) {
      utilityNames.add(posix.basename(directory));
    }
  }
  const result = new Map<string, GoFileRuns>();
  for (const [file, scan] of scans) {
    if (!file.endsWith("_test.go")) {
      continue;
    }
    const imported = importPaths(files.get(file) ?? "").some((path) =>
      [...utilityNames].some(
        (name) => path === name || path.endsWith(`/${name}`),
      ),
    );
    const widened = imported || helperDirectories.has(posix.dirname(file));
    const functions = widened ? scan.tests : scan.functions;
    if (functions.length === 0) {
      continue;
    }
    const extra = functions.filter((name) => !scan.functions.includes(name));
    result.set(file, {
      ...scan,
      functions,
      calls: scan.calls + extra.length,
    });
  }
  return result;
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function firstLine(text: string): string {
  return text.trim().split("\n")[0] ?? "";
}

// EN: Names of the dynamic functions reported for one package directory, or the reason they are not available.
// RU: Имена динамических функций, отчитанные для каталога пакета, либо причина их отсутствия.
async function runDirectory(options: {
  cwd: string;
  profile: ProfileConfig;
  directory: string;
  functions: readonly string[];
  timeoutMs: number | undefined;
}): Promise<
  | {
      readonly ok: true;
      readonly tests: readonly { name: string; status: string }[];
    }
  | { readonly ok: false; readonly reason: string }
> {
  const command = options.profile.commands.test_selected ?? null;
  if (command === null) {
    return { ok: false, reason: "commands.test_selected is not configured" };
  }
  try {
    const run = await runTestCommand({
      cwd: options.cwd,
      // EN: Only the report format of the profile is read by the runner.
      // RU: Средство запуска читает из профиля только формат отчета.
      config: { profile_config: options.profile } as EffectiveConfig,
      command,
      regex: `^(?:${options.functions.join("|")})$`,
      packages: [options.directory === "." ? "." : `./${options.directory}`],
      ...(options.timeoutMs === undefined
        ? {}
        : { timeoutMs: options.timeoutMs }),
    });
    if (run.timedOut) {
      return { ok: false, reason: "commands.test_selected timed out" };
    }
    if (run.report === null) {
      return {
        ok: false,
        reason: run.problem ?? "commands.test_selected produced no report",
      };
    }
    for (const scope of run.report.scopes) {
      if (scope.timedOut || scope.panicked) {
        return {
          ok: false,
          reason: `package ${scope.scope} ${scope.timedOut ? "timed out" : "panicked"} before all subtests were reported`,
        };
      }
      if (scope.setupFailure !== null) {
        const detail = firstLine(scope.setupFailure.message);
        return {
          ok: false,
          reason: `package ${scope.scope} failed to ${scope.setupFailure.kind === "import" ? "resolve imports" : "build"}${detail === "" ? "" : `: ${detail}`}`,
        };
      }
    }
    // EN: A panic is attributed to the running test, so the test outputs are checked as well as the scopes.
    // RU: Паника относится к выполняющемуся тесту, поэтому проверяются и выводы тестов, и области.
    const aborted = run.report.tests.find(
      (test) =>
        test.status === "unfinished" || /(^|\n)panic: /.test(test.output),
    );
    if (aborted !== undefined) {
      return {
        ok: false,
        reason: `go test aborted while running ${aborted.name}`,
      };
    }
    return {
      ok: true,
      tests: run.report.tests.map((test) => ({
        name: test.name,
        status: test.status,
      })),
    };
  } catch (error) {
    return { ok: false, reason: describeError(error) };
  }
}

/**
 * EN: Subtest names reported by `go test -json` for the dynamic functions of each file; never throws.
 * RU: Имена подтестов из `go test -json` для динамических функций каждого файла; не выбрасывает исключений.
 */
export async function goSubtestNames(options: {
  cwd: string;
  profile: ProfileConfig;
  files: ReadonlyMap<string, string>;
  timeoutMs?: number;
}): Promise<Map<string, GoSubtestOutcome>> {
  const byDirectory = new Map<
    string,
    { file: string; functions: readonly string[] }[]
  >();
  for (const [file, runs] of packageDynamicRuns(options.files)) {
    const directory = posix.dirname(file);
    const group = byDirectory.get(directory) ?? [];
    group.push({ file, functions: runs.functions });
    byDirectory.set(directory, group);
  }
  const result = new Map<string, GoSubtestOutcome>();
  for (const [directory, group] of byDirectory) {
    const functions = [...new Set(group.flatMap((item) => item.functions))];
    const outcome = await runDirectory({
      cwd: options.cwd,
      profile: options.profile,
      directory,
      functions: functions.sort(),
      timeoutMs: options.timeoutMs,
    });
    for (const { file, functions: own } of group) {
      if (!outcome.ok) {
        result.set(file, outcome);
        continue;
      }
      const belongs = (reported: string, name: string): boolean =>
        reported === name || reported.startsWith(`${name}/`);
      const missing = own.find(
        (name) => !outcome.tests.some((test) => belongs(test.name, name)),
      );
      if (missing !== undefined) {
        result.set(file, {
          ok: false,
          reason: `go test reported no events for ${missing}`,
        });
        continue;
      }
      // EN: A failed or skipped function without a subtest stopped before its table loop: its names are unknown.
      // RU: Упавшая или пропущенная функция без подтестов остановилась до цикла по таблице: ее имена неизвестны.
      const empty = own.find((name) => {
        const top = outcome.tests.find((test) => test.name === name);
        return (
          (top?.status === "failed" || top?.status === "skipped") &&
          !outcome.tests.some((test) => test.name.startsWith(`${name}/`))
        );
      });
      if (empty !== undefined) {
        result.set(file, {
          ok: false,
          reason: `${empty} reported no subtests`,
        });
        continue;
      }
      const names = outcome.tests
        .map((test) => test.name)
        .filter((reported) => own.some((name) => belongs(reported, name)));
      result.set(file, { ok: true, names: [...new Set(names)].sort() });
    }
  }
  return result;
}
