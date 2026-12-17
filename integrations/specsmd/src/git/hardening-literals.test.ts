// EN: Test of deferred-findings-git-cli AC-3 and EC-5: no test file of `src/git` holds a line that matches a default
// EN: `commit.forbidden_patterns` expression, so that `aidlc-git intent finish` does not report the tests of the intent.
// EN: The patterns below are built from parts, so this file does not match them itself.
// RU: Тест deferred-findings-git-cli AC-3 и EC-5: ни один тестовый файл `src/git` не содержит строки, подходящей под
// RU: выражение `commit.forbidden_patterns` по умолчанию, чтобы `aidlc-git intent finish` не сообщал о тестах интента.
// RU: Шаблоны ниже собраны из частей, поэтому этот файл сам под них не подходит.
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = dirname(fileURLToPath(import.meta.url));

const PATTERNS = [
  ["Co-[Aa]uthored", "-[Bb]y:"].join(""),
  ["[Gg]enerated", " (with|by)"].join(""),
].map((source) => new RegExp(source));

function testFiles(directory: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      found.push(...testFiles(path));
    } else if (
      entry.name.endsWith(".test.ts") ||
      entry.name === "test-helpers.ts"
    ) {
      found.push(path);
    }
  }
  return found.sort();
}

describe("attribution literals in the tests of src/git", () => {
  it("deferred-findings-git-cli#AC-3 no test file holds a line that matches a default forbidden pattern", () => {
    const hits: string[] = [];
    for (const file of testFiles(ROOT)) {
      readFileSync(file, "utf8")
        .split("\n")
        .forEach((line, index) => {
          if (PATTERNS.some((pattern) => pattern.test(line))) {
            hits.push(`${relative(ROOT, file)}:${String(index + 1)}`);
          }
        });
    }
    expect(hits).toEqual([]);
  });
});
