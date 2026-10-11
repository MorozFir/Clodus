// EN: Subtest names of Go tests created with a non-literal `t.Run` name, read from a `go test -json` run.
// RU: Имена подтестов Go, созданных с нелитеральным именем `t.Run`, из запуска `go test -json`.
import { posix } from "node:path";
import { runTestCommand } from "./run-tests.js";
import type { EffectiveConfig, ProfileConfig } from "./types.js";

export interface GoDynamicRuns {
  readonly functions: readonly string[];
  readonly calls: number;
}

export type GoSubtestOutcome =
  | { readonly ok: true; readonly names: readonly string[] }
  | { readonly ok: false; readonly reason: string };

// EN: Source with comments and the contents of strings and runes blanked; quotes and line breaks stay in place.
// RU: Исходный текст с пустыми комментариями и содержимым строк и рун; кавычки и переводы строк остаются на месте.
function blankGo(content: string): string {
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
      blank(i + 1, Math.min(j, content.length));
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

const TEST_FUNCTION = /^func\s+(Test\w*)\s*\(/gm;
// EN: A `<ident>.Run(` call whose first argument is not a string literal.
// RU: Вызов `<ident>.Run(`, первый аргумент которого не строковый литерал.
const DYNAMIC_RUN = /\b[A-Za-z_]\w*\s*\.\s*Run\s*\(\s*(?!["`])(?=\S)/g;

/**
 * EN: Top-level test functions with a dynamic `t.Run` and the number of dynamic calls of a Go test file.
 * RU: Функции верхнего уровня с динамическим `t.Run` и число динамических вызовов в файле Go-тестов.
 */
export function findDynamicRuns(content: string): GoDynamicRuns {
  const code = blankGo(content);
  const ranges: { name: string; from: number; to: number }[] = [];
  for (const match of code.matchAll(TEST_FUNCTION)) {
    const open = code.indexOf("{", match.index);
    if (open !== -1) {
      ranges.push({
        name: match[1] ?? "",
        from: match.index,
        to: closingBrace(code, open),
      });
    }
  }
  const functions = new Set<string>();
  let calls = 0;
  for (const call of code.matchAll(DYNAMIC_RUN)) {
    calls += 1;
    const owner = ranges.find(
      (range) => call.index >= range.from && call.index <= range.to,
    );
    if (owner !== undefined) {
      functions.add(owner.name);
    }
  }
  return { functions: [...functions].sort(), calls };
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
  | { readonly ok: true; readonly names: readonly string[] }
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
      if (scope.setupFailure !== null) {
        const detail = firstLine(scope.setupFailure.message);
        return {
          ok: false,
          reason: `package ${scope.scope} failed to ${scope.setupFailure.kind === "import" ? "resolve imports" : "build"}${detail === "" ? "" : `: ${detail}`}`,
        };
      }
    }
    return { ok: true, names: run.report.tests.map((test) => test.name) };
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
  for (const [file, content] of options.files) {
    const { functions } = findDynamicRuns(content);
    if (functions.length === 0) {
      continue;
    }
    const directory = posix.dirname(file);
    const group = byDirectory.get(directory) ?? [];
    group.push({ file, functions });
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
      const missing = own.find(
        (name) =>
          !outcome.names.some(
            (reported) => reported === name || reported.startsWith(`${name}/`),
          ),
      );
      if (missing !== undefined) {
        result.set(file, {
          ok: false,
          reason: `go test reported no events for ${missing}`,
        });
        continue;
      }
      const names = outcome.names.filter((reported) =>
        own.some(
          (name) => reported === name || reported.startsWith(`${name}/`),
        ),
      );
      result.set(file, { ok: true, names: [...new Set(names)].sort() });
    }
  }
  return result;
}
