// EN: Selection of tests for the profile's `test_selected` command.
// RU: Выбор тестов для команды `test_selected` профиля.
import { posix } from "node:path";
import type { ReportFormat } from "./types.js";
import { splitTestId } from "./traceability.js";

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * EN: Anchored alternation of test names and the package arguments for Go; selection only narrows the run,
 * EN: results are always matched to the planned ids afterwards.
 * RU: Привязанная альтернатива имен тестов и аргументы пакетов для Go; выбор лишь сужает запуск,
 * RU: результаты затем всегда сопоставляются с запланированными идентификаторами.
 * EN: For vitest ids the name is split on " > ", every part is regex-escaped and the parts are joined with
 * EN: `(?: | > )`, so a title that itself contains " > " still matches the full name used by `-t`.
 * RU: Для идентификаторов vitest имя делится по " > ", каждая часть экранируется, части соединяются
 * RU: через `(?: | > )`, поэтому заголовок с " > " внутри тоже совпадает с полным именем для `-t`.
 */
export function selectionFor(
  format: ReportFormat,
  ids: readonly string[],
): { regex: string; packages: string[] } {
  const parts = ids.map((id) => splitTestId(id));
  if (format === "go-test-json") {
    const names = new Set(
      parts.map((part) => part.name.split("/")[0] ?? part.name),
    );
    const packages = new Set(
      parts.map((part) => {
        const dir = posix.dirname(part.file);
        return dir === "." ? "." : `./${dir}`;
      }),
    );
    return {
      regex: `^(?:${[...names].map(escapeRegExp).join("|")})$`,
      packages: [...packages],
    };
  }
  const names = new Set(
    parts.map((part) =>
      part.name.split(" > ").map(escapeRegExp).join("(?: | > )"),
    ),
  );
  return {
    regex: `^(?:${[...names].join("|")})$`,
    packages: [],
  };
}
