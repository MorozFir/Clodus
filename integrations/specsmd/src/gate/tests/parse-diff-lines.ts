// EN: Added and changed line numbers from `git diff -U0` output.
// RU: Номера добавленных и измененных строк из вывода `git diff -U0`.

const HUNK = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/;

function unquote(raw: string): string {
  if (!raw.startsWith('"') || !raw.endsWith('"')) {
    return raw;
  }
  const bytes: number[] = [];
  const body = raw.slice(1, -1);
  for (let i = 0; i < body.length; i += 1) {
    const char = body.charAt(i);
    if (char !== "\\") {
      bytes.push(...Buffer.from(char, "utf8"));
      continue;
    }
    const next = body.charAt(i + 1);
    const octal = /^[0-7]{3}/.exec(body.slice(i + 1, i + 4));
    if (octal !== null) {
      bytes.push(parseInt(octal[0], 8));
      i += 3;
    } else {
      const map: Record<string, string> = {
        n: "\n",
        t: "\t",
        '"': '"',
        "\\": "\\",
      };
      bytes.push(...Buffer.from(map[next] ?? next, "utf8"));
      i += 1;
    }
  }
  return Buffer.from(bytes).toString("utf8");
}

/**
 * EN: Maps each file with added or changed lines to those line numbers of the new version;
 * EN: deleted and binary files are omitted.
 * RU: Сопоставляет каждому файлу с добавленными или измененными строками номера этих строк новой версии;
 * RU: удаленные и бинарные файлы пропускаются.
 */
export function parseAddedLines(diff: string): Map<string, number[]> {
  const result = new Map<string, number[]>();
  let current: string | null = null;
  for (const line of diff.split("\n")) {
    if (line.startsWith("diff --git ")) {
      current = null;
    } else if (line.startsWith("+++ ")) {
      const target = line.slice(4).replace(/\t$/, "");
      current =
        target === "/dev/null" ? null : unquote(target).replace(/^b\//, "");
    } else if (current !== null) {
      const match = HUNK.exec(line);
      if (match !== null) {
        const start = Number(match[1]);
        const count = match[2] === undefined ? 1 : Number(match[2]);
        if (count > 0) {
          const lines = result.get(current) ?? [];
          for (let n = start; n < start + count; n += 1) {
            lines.push(n);
          }
          result.set(current, lines);
        }
      }
    }
  }
  return result;
}

/**
 * EN: Checks the parsed diff against the names of the changed files: every parsed path must be a changed file and
 * EN: changed files must not come with a diff that has no file header. An empty result means the diff can be trusted.
 * RU: Сверяет разобранный diff с именами измененных файлов: каждый разобранный путь должен быть измененным файлом, а
 * RU: измененные файлы не должны сопровождаться diff без заголовков файлов. Пустой результат означает, что diff надежен.
 */
export function diffMismatch(
  diff: string,
  parsed: ReadonlyMap<string, readonly number[]>,
  names: readonly string[],
): string[] {
  const known = new Set(names);
  const problems: string[] = [];
  for (const path of parsed.keys()) {
    if (!known.has(path)) {
      problems.push(
        `diff path ${path} is not a changed file; the diff cannot be matched with git diff --name-only`,
      );
    }
  }
  if (names.length > 0 && !/^diff --git /m.test(diff)) {
    problems.push(
      `files changed (${names.slice(0, 3).join(", ")}${names.length > 3 ? ", ..." : ""}) but the diff has no file header`,
    );
  }
  return problems;
}
