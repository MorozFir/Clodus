// EN: Tests of the pure checks of `intent finish` (finish-intent-gate AC-3, AC-4, EC-1, EC-6): the docs mirror and the
// EN: scan of added lines for forbidden patterns; the checks that read the repository are tested through the command.
// RU: Тесты чистых проверок `intent finish` (finish-intent-gate AC-3, AC-4, EC-1, EC-6): зеркало документации и поиск
// RU: запрещенных шаблонов в добавленных строках; проверки, читающие репозиторий, проверяются через команду.
import fc from "fast-check";
import { assertProperty } from "../test-helpers.js";
import { describe, expect, it } from "vitest";
import type { Change, ChangeKind } from "../messages/changes.js";
import {
  ALLOWED_PATHS,
  ALLOWED_PATHSPEC,
  checkDocsMirror,
  scanForbiddenPatterns,
} from "./checks.js";
import { CO_AUTHORED, GENERATED } from "../test-helpers.js";

const change = (path: string, kind: ChangeKind = "A"): Change => ({
  kind,
  path,
});

const paths = (failures: readonly { path?: string }[]): string[] =>
  failures.map((failure) => failure.path ?? "").sort();

describe("checkDocsMirror", () => {
  it("finish-intent-gate AC-3 a file in docs/en without the same name in docs/ru is reported by name", () => {
    const failures = checkDocsMirror([change("docs/en/guide.md")]);
    expect(failures).toHaveLength(1);
    expect(failures[0]).toMatchObject({
      check: "docs",
      path: "docs/en/guide.md",
    });
    expect(failures[0]?.message).toContain("docs/en/guide.md");
    expect(failures[0]?.message).toContain("docs/ru/guide.md");
  });

  it("finish-intent-gate AC-3 a file in docs/ru without the same name in docs/en is reported by name", () => {
    const failures = checkDocsMirror([change("docs/ru/guide.md")]);
    expect(failures).toHaveLength(1);
    expect(failures[0]).toMatchObject({
      check: "docs",
      path: "docs/ru/guide.md",
    });
    expect(failures[0]?.message).toContain("docs/en/guide.md");
  });

  it("finish-intent-gate AC-3 a pair changed in both languages is not reported", () => {
    expect(
      checkDocsMirror([
        change("docs/en/a/b.md", "M"),
        change("docs/ru/a/b.md", "A"),
      ]),
    ).toEqual([]);
  });

  it("finish-intent-gate EC-6 README.md without README.ru.md and the reverse are reported like docs files", () => {
    expect(paths(checkDocsMirror([change("README.md", "M")]))).toEqual([
      "README.md",
    ]);
    expect(paths(checkDocsMirror([change("README.ru.md", "M")]))).toEqual([
      "README.ru.md",
    ]);
    expect(
      checkDocsMirror([change("README.md", "M"), change("README.ru.md", "M")]),
    ).toEqual([]);
  });

  it("finish-intent-gate EC-6 a docs file deleted in one language and kept in the other is reported", () => {
    expect(paths(checkDocsMirror([change("docs/ru/old.md", "D")]))).toEqual([
      "docs/ru/old.md",
    ]);
  });

  it("finish-intent-gate EC-6 other paths are not part of the mirror", () => {
    expect(
      checkDocsMirror([
        change("docs/other/x.md"),
        change("src/docs/en/x.md"),
        change("integrations/x/README.md"),
        change("README.md.bak"),
      ]),
    ).toEqual([]);
  });

  it("finish-intent-gate AC-3 property: exactly the changed docs and README paths whose counterpart is not changed are reported", async () => {
    const names = ["a.md", "b/c.md", "d.md", "README.md"];
    const pool = [
      ...names.map((name) => `docs/en/${name}`),
      ...names.map((name) => `docs/ru/${name}`),
      "README.md",
      "README.ru.md",
      "docs/other/x.md",
      "src/a.ts",
      "README.md.bak",
    ];
    const counterpart = (path: string): string | undefined => {
      if (path.startsWith("docs/en/")) {
        return `docs/ru/${path.slice("docs/en/".length)}`;
      }
      if (path.startsWith("docs/ru/")) {
        return `docs/en/${path.slice("docs/ru/".length)}`;
      }
      if (path === "README.md") {
        return "README.ru.md";
      }
      return path === "README.ru.md" ? "README.md" : undefined;
    };
    await assertProperty(
      fc.property(
        fc.subarray(pool),
        fc.array(fc.constantFrom<ChangeKind>("A", "M", "D"), {
          minLength: pool.length,
          maxLength: pool.length,
        }),
        (selected, kinds) => {
          const changes = selected.map((path, index) =>
            change(path, kinds[index] ?? "M"),
          );
          // EN: A path is reported when its counterpart is not changed, or when it is kept (A, M) while the
          // EN: counterpart is deleted (the deletion reading of the mirror, deferred-findings-git-cli#EC-9).
          // RU: Путь сообщается, если его пары нет среди изменений либо он сохранен (A, M), а пара удалена
          // RU: (чтение зеркала через удаление, deferred-findings-git-cli#EC-9).
          const kindOf = (path: string): ChangeKind | undefined => {
            const index = selected.indexOf(path);
            return index === -1 ? undefined : (kinds[index] ?? "M");
          };
          const expected = selected
            .filter((path) => {
              const other = counterpart(path);
              if (other === undefined) {
                return false;
              }
              const otherKind = kindOf(other);
              return (
                otherKind === undefined ||
                (kindOf(path) !== "D" && otherKind === "D")
              );
            })
            .sort();
          const failures = checkDocsMirror(changes);
          expect(paths(failures)).toEqual(expected);
          expect(failures.every((failure) => failure.check === "docs")).toBe(
            true,
          );
        },
      ),
      { numRuns: 150 },
    );
  });
});

// EN: `git diff -U0` text of a new file with `lines`.
// RU: Текст `git diff -U0` нового файла со строками `lines`.
function addedFile(path: string, lines: readonly string[]): string {
  return [
    `diff --git a/${path} b/${path}`,
    "new file mode 100644",
    "index 0000000..1111111",
    "--- /dev/null",
    `+++ b/${path}`,
    `@@ -0,0 +1,${String(lines.length)} @@`,
    ...lines.map((line) => `+${line}`),
    "",
  ].join("\n");
}

const PATTERNS = ["Co-[Aa]uthored-[Bb]y:", "[Gg]enerated (with|by)"];

describe("ALLOWED_PATHS", () => {
  it("finish-intent-gate EC-1 the fixed list is the agent directories, memory-bank and the two instruction files", () => {
    expect([...ALLOWED_PATHS].sort()).toEqual(
      [
        ".claude/",
        ".specsmd/",
        "memory-bank/",
        "CLAUDE.md",
        "CLAUDE.local.md",
      ].sort(),
    );
  });
});

describe("ALLOWED_PATHSPEC", () => {
  it("excludes every allowed path from the pattern diff at the repository top", () => {
    expect(ALLOWED_PATHSPEC).toEqual([
      "--",
      ".",
      ":(exclude,top).claude",
      ":(exclude,top).specsmd",
      ":(exclude,top)memory-bank",
      ":(exclude,top,literal)CLAUDE.md",
      ":(exclude,top,literal)CLAUDE.local.md",
    ]);
    expect(ALLOWED_PATHSPEC.length).toBe(ALLOWED_PATHS.length + 2);
  });
});

describe("scanForbiddenPatterns", () => {
  it("finish-intent-gate AC-4 a matching added line is reported with file, line and pattern", () => {
    const failures = scanForbiddenPatterns(
      addedFile("src/a.ts", [
        "ok",
        "ok",
        "// " + GENERATED + " by a tool",
        "ok",
      ]),
      PATTERNS,
    );
    expect(failures).toHaveLength(1);
    expect(failures[0]).toMatchObject({
      check: "pattern",
      path: "src/a.ts",
      line: 3,
      pattern: "[Gg]enerated (with|by)",
    });
  });

  it("finish-intent-gate EC-1 the reported line is the line number in the new file of a modified file", () => {
    const diff = [
      "diff --git a/src/b.ts b/src/b.ts",
      "index 1111111..2222222 100644",
      "--- a/src/b.ts",
      "+++ b/src/b.ts",
      "@@ -6,2 +6,1 @@",
      "-old line six",
      "-old line seven",
      "+" + CO_AUTHORED + ": someone",
      "@@ -20,0 +20,2 @@",
      "+fine",
      "+also " + GENERATED + " with a tool",
      "",
    ].join("\n");
    const failures = scanForbiddenPatterns(diff, PATTERNS);
    expect(
      failures.map((failure) => [failure.path, failure.line, failure.pattern]),
    ).toEqual([
      ["src/b.ts", 6, "Co-[Aa]uthored-[Bb]y:"],
      ["src/b.ts", 21, "[Gg]enerated (with|by)"],
    ]);
  });

  it("finish-intent-gate EC-1 removed lines and the file headers are not scanned", () => {
    const diff = [
      "diff --git a/src/c.ts b/src/c.ts",
      "index 1111111..2222222 100644",
      "--- a/src/c.ts",
      "+++ b/src/c.ts",
      "@@ -3,1 +3,1 @@",
      "-// " + GENERATED + " by a tool",
      "+// clean",
      "",
    ].join("\n");
    expect(scanForbiddenPatterns(diff, PATTERNS)).toEqual([]);
  });

  it("finish-intent-gate EC-1 a binary file produces no failure", () => {
    const diff = [
      "diff --git a/img.bin b/img.bin",
      "new file mode 100644",
      "index 0000000..1111111",
      "Binary files /dev/null and b/img.bin differ",
      "",
    ].join("\n");
    expect(scanForbiddenPatterns(diff, PATTERNS)).toEqual([]);
  });

  it.each([
    { label: "a file below .claude/", path: ".claude/agents/a.md" },
    { label: "a file below .specsmd/", path: ".specsmd/aidlc/x.md" },
    { label: "a file below memory-bank/", path: "memory-bank/bolts/b/bolt.md" },
    { label: "CLAUDE.md", path: "CLAUDE.md" },
    { label: "CLAUDE.local.md", path: "CLAUDE.local.md" },
  ])(
    "finish-intent-gate AC-4 $label is allowed and is not scanned",
    ({ path }) => {
      expect(
        scanForbiddenPatterns(
          addedFile(path, [GENERATED + " by an agent"]),
          PATTERNS,
        ),
      ).toEqual([]);
    },
  );

  it.each([
    { label: "a nested .claude directory", path: "src/.claude/a.md" },
    { label: "a nested memory-bank directory", path: "docs/memory-bank/x.md" },
    { label: "a nested CLAUDE.md", path: "docs/CLAUDE.md" },
    {
      label: "a directory that only starts with .claude",
      path: ".claudex/a.md",
    },
    { label: "a file that only starts with CLAUDE.md", path: "CLAUDE.md.bak" },
  ])(
    "finish-intent-gate AC-4 $label is not allowed and is scanned",
    ({ path }) => {
      const failures = scanForbiddenPatterns(
        addedFile(path, [GENERATED + " by an agent"]),
        PATTERNS,
      );
      expect(failures).toHaveLength(1);
      expect(failures[0]).toMatchObject({ check: "pattern", path, line: 1 });
    },
  );

  it("finish-intent-gate AC-4 every file and every pattern of the diff is reported", () => {
    const diff = [
      addedFile("src/a.ts", [CO_AUTHORED + ": x"]),
      addedFile("src/b.ts", ["fine", GENERATED + " with y"]),
    ].join("");
    const failures = scanForbiddenPatterns(diff, PATTERNS);
    expect(
      failures.map(
        (failure) => `${failure.path ?? ""}:${String(failure.line)}`,
      ),
    ).toEqual(["src/a.ts:1", "src/b.ts:2"]);
  });

  it("finish-intent-gate AC-4 property: an added line that matches a pattern outside the allowed paths is reported with its path, line and pattern", async () => {
    const allowed = [
      ".claude/a.md",
      ".specsmd/b.md",
      "memory-bank/c/d.md",
      "CLAUDE.md",
      "CLAUDE.local.md",
    ];
    const open = ["src/a.ts", "docs/en/x.md", "lib/deep/y.ts", "z.txt"];
    const plain = fc.constantFrom("alpha", "beta gamma", "x = 1;", "");
    const hit = fc.constantFrom("TODO fix", "see FIXME-12 here", "TODO");
    const lineKind = fc.record({ hit: fc.boolean(), plain, matching: hit });
    await assertProperty(
      fc.property(
        fc.uniqueArray(fc.constantFrom(...open, ...allowed), {
          minLength: 1,
          maxLength: 5,
        }),
        fc.array(lineKind, { minLength: 1, maxLength: 8 }),
        (files, shape) => {
          const patterns = ["TODO", "FIXME-\\d+"];
          const texts = shape.map((item) =>
            item.hit ? item.matching : item.plain,
          );
          const diff = files.map((path) => addedFile(path, texts)).join("");
          const expected: string[] = [];
          for (const path of files) {
            if (allowed.includes(path)) {
              continue;
            }
            texts.forEach((text, index) => {
              for (const pattern of patterns) {
                if (new RegExp(pattern).test(text)) {
                  expected.push(`${path}:${String(index + 1)}:${pattern}`);
                }
              }
            });
          }
          const actual = scanForbiddenPatterns(diff, patterns).map(
            (failure) =>
              `${failure.path ?? ""}:${String(failure.line)}:${failure.pattern ?? ""}`,
          );
          expect(actual.sort()).toEqual(expected.sort());
        },
      ),
      { numRuns: 120 },
    );
  });
});

describe("checkDocsMirror deletion reading", () => {
  it("deferred-findings-git-cli#EC-9 a docs file deleted in en while the ru file is modified reports the kept ru file", () => {
    expect(
      paths(
        checkDocsMirror([
          change("docs/en/guide.md", "D"),
          change("docs/ru/guide.md", "M"),
        ]),
      ),
    ).toEqual(["docs/ru/guide.md"]);
  });

  it("deferred-findings-git-cli#EC-9 a docs file deleted in ru while the en file is added reports the kept en file", () => {
    expect(
      paths(
        checkDocsMirror([
          change("docs/ru/guide.md", "D"),
          change("docs/en/guide.md", "A"),
        ]),
      ),
    ).toEqual(["docs/en/guide.md"]);
  });

  it("deferred-findings-git-cli#EC-9 a README deleted in one language while the other is modified reports the kept one", () => {
    expect(
      paths(
        checkDocsMirror([
          change("README.ru.md", "D"),
          change("README.md", "M"),
        ]),
      ),
    ).toEqual(["README.md"]);
  });

  it("deferred-findings-git-cli#EC-9 a deletion of both counterparts is clean", () => {
    expect(
      checkDocsMirror([
        change("docs/en/guide.md", "D"),
        change("docs/ru/guide.md", "D"),
      ]),
    ).toEqual([]);
  });
});

// EN: `git diff -U0` text of a new file whose header names `header` and whose first added line is `line`.
// RU: Текст `git diff -U0` нового файла, заголовок которого называет `header`, а первая добавленная строка - `line`.
function quotedFile(header: string, line: string): string {
  return [
    `diff --git "a/x" ${header}`,
    "new file mode 100644",
    "--- /dev/null",
    `+++ ${header}`,
    "@@ -0,0 +1 @@",
    `+${line}`,
    "",
  ].join("\n");
}

describe("scanForbiddenPatterns quoted header paths", () => {
  const hit = ["Gener", "ated with a tool"].join("");
  const pattern = ["[Gg]enerated", " (with|by)"].join("");

  function expectScanned(header: string, path: string): void {
    const failures = scanForbiddenPatterns(quotedFile(header, hit), [pattern]);
    expect(failures).toEqual([
      expect.objectContaining({ path, line: 1, check: "pattern" }),
    ]);
  }

  it("deferred-findings-git-cli#EC-12 the lines of a file whose header holds an escaped double quote are scanned under the decoded path", () => {
    expectScanned(String.raw`"b/docs/en/say \"hi\".md"`, 'docs/en/say "hi".md');
  });

  it("deferred-findings-git-cli#EC-12 the lines of a file whose header holds an escaped backslash are scanned under the decoded path", () => {
    expectScanned(String.raw`"b/docs/en/a\\b.md"`, String.raw`docs/en/a\b.md`);
  });

  it("deferred-findings-git-cli#EC-12 the lines of a file whose header holds an escaped tab are scanned under the decoded path", () => {
    expectScanned(String.raw`"b/docs/en/a\tb.md"`, "docs/en/a\tb.md");
  });

  it("deferred-findings-git-cli#EC-12 the lines of a file whose header holds an escaped line feed are scanned under the decoded path", () => {
    expectScanned(String.raw`"b/docs/en/a\nb.md"`, "docs/en/a\nb.md");
  });

  it("deferred-findings-git-cli#EC-12 the lines of a file whose header holds octal escapes of UTF-8 bytes are scanned under the decoded path", () => {
    expectScanned(String.raw`"b/docs/en/\320\277.md"`, "docs/en/\u043f.md");
  });

  it("deferred-findings-git-cli#EC-12 a target header that cannot be parsed fails closed with a pattern failure naming the header", () => {
    const header = String.raw`"b/docs/en/unterminated.md`;
    const failures = scanForbiddenPatterns(quotedFile(header, "plain"), [
      pattern,
    ]);
    expect(failures).toHaveLength(1);
    expect(failures[0]?.check).toBe("pattern");
    expect(failures[0]?.message).toContain(header);
  });
});
