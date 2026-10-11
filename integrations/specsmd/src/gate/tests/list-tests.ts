// EN: Test names listed by the runner (`commands.list`) without running any test.
// RU: Имена тестов из списка средства запуска (`commands.list`) без запуска тестов.
import { isAbsolute, relative, resolve, sep } from "node:path";
import { ConfigError } from "./config.js";
import { isRecord } from "./shape.js";
import { runStep } from "./run-step.js";
import type { ProfileConfig } from "./types.js";

export type ListOutcome =
  | {
      readonly ok: true;
      readonly files: ReadonlyMap<string, readonly string[]>;
    }
  | { readonly ok: false; readonly reason: string };

// EN: Repository-relative POSIX path of `file`, or `null` when it lies outside `root`.
// RU: Путь `file` относительно репозитория в формате POSIX либо `null`, если он вне `root`.
function confine(root: string, file: string): string | null {
  const rel = relative(resolve(root), resolve(root, file));
  if (
    rel === "" ||
    rel === ".." ||
    rel.startsWith(`..${sep}`) ||
    isAbsolute(rel)
  ) {
    return null;
  }
  return rel.split(sep).join("/");
}

/**
 * EN: Parses `[{ name, file, projectName? }]` into sorted unique names per repository-relative POSIX path; files
 * EN: outside `root` are dropped. Invalid JSON or shape throws.
 * RU: Разбирает `[{ name, file, projectName? }]` в отсортированные уникальные имена по пути относительно репозитория
 * RU: в формате POSIX; файлы вне `root` отбрасываются. Неверный JSON или форма вызывают исключение.
 */
export function parseVitestList(
  content: string,
  root: string,
): Map<string, string[]> {
  const value: unknown = JSON.parse(content);
  if (!Array.isArray(value)) {
    throw new TypeError("list output must be an array");
  }
  const grouped = new Map<string, Set<string>>();
  for (const [index, entry] of value.entries()) {
    if (
      !isRecord(entry) ||
      typeof entry.name !== "string" ||
      typeof entry.file !== "string"
    ) {
      throw new TypeError(
        `list entry ${String(index)} must have string "name" and "file"`,
      );
    }
    const path = confine(root, entry.file);
    if (path === null) {
      continue;
    }
    const names = grouped.get(path) ?? new Set<string>();
    names.add(entry.name);
    grouped.set(path, names);
  }
  const result = new Map<string, string[]>();
  for (const [path, names] of grouped) {
    result.set(path, [...names].sort());
  }
  return result;
}

// EN: ANSI escape sequences: CSI (`ESC [ ... final`), OSC (`ESC ] ... BEL|ESC \`) and two-character escapes.
// RU: Escape-последовательности ANSI: CSI (`ESC [ ... финальный`), OSC (`ESC ] ... BEL|ESC \`) и двухсимвольные escape.
/* eslint-disable no-control-regex */
const ANSI =
  /\u001b\[[\u0020-\u003f]*[\u0040-\u007e]|\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)?|\u001b[\u0020-\u007e]/g;
// EN: C0 controls, DEL, C1 controls and the Unicode line and paragraph separators.
// RU: Управляющие символы C0, DEL, управляющие символы C1 и разделители строк и абзацев Unicode.
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g;
/* eslint-enable no-control-regex */

// EN: Text on one line without control characters: escape sequences are removed, every run of control characters and blanks becomes a single space.
// RU: Текст в одну строку без управляющих символов: escape-последовательности удаляются, каждая серия управляющих символов и пробелов заменяется одним пробелом.
function oneLine(text: string): string {
  return text
    .replace(ANSI, "")
    .replace(CONTROL, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

// EN: Failure reason with the last lines of the command output appended on the same line when there are any.
// RU: Причина сбоя с добавленными в той же строке последними строками вывода команды, если они есть.
function withOutput(reason: string, outputTail: string): string {
  const tail = oneLine(outputTail);
  return tail === "" ? reason : `${reason}: ${tail}`;
}

function describeError(error: unknown): string {
  return oneLine(error instanceof Error ? error.message : String(error));
}

/**
 * EN: Runs `commands.list` once and returns the listed names; never throws.
 * RU: Один раз запускает `commands.list` и возвращает перечисленные имена; не выбрасывает исключений.
 */
export async function listTestNames(options: {
  cwd: string;
  profile: ProfileConfig;
  timeoutMs?: number;
}): Promise<ListOutcome> {
  const { cwd, profile } = options;
  const command = profile.commands.list ?? null;
  if (command === null) {
    return { ok: false, reason: "commands.list is not configured" };
  }
  if (profile.report_format !== "vitest-json") {
    return {
      ok: false,
      reason: `commands.list supports only the vitest-json report format, not ${profile.report_format}`,
    };
  }
  try {
    const run = await runStep({
      cwd,
      command,
      read: "out",
      ...(options.timeoutMs === undefined
        ? {}
        : { timeoutMs: options.timeoutMs }),
    });
    if (run.timedOut) {
      return {
        ok: false,
        reason: "commands.list timed out",
      };
    }
    if (run.exitStatus !== 0) {
      return {
        ok: false,
        reason: withOutput(
          run.exitStatus === null
            ? "commands.list was terminated without an exit status"
            : `commands.list exited with status ${String(run.exitStatus)}`,
          run.outputTail,
        ),
      };
    }
    if (run.content === null) {
      return {
        ok: false,
        reason: withOutput(
          "commands.list wrote no output file",
          run.outputTail,
        ),
      };
    }
    return { ok: true, files: parseVitestList(run.content, cwd) };
  } catch (error) {
    const reason =
      error instanceof ConfigError
        ? oneLine(error.message)
        : `commands.list output is invalid: ${describeError(error)}`;
    return { ok: false, reason };
  }
}
